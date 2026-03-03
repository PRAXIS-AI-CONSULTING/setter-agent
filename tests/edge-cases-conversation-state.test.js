/**
 * Edge-case tests for ConversationManager
 * Focuses on Redis failures, race conditions, archival, data integrity
 */

let mockStore = {};
let mockSets = {};
let mockRedisInstance;

jest.mock("ioredis", () => {
  return jest.fn().mockImplementation(() => {
    mockRedisInstance = {
      get: jest.fn(async (key) => mockStore[key] || null),
      setex: jest.fn(async (key, ttl, value) => {
        mockStore[key] = value;
      }),
      del: jest.fn(async (key) => {
        delete mockStore[key];
      }),
      sadd: jest.fn(async (key, ...members) => {
        if (!mockSets[key]) mockSets[key] = new Set();
        members.forEach((m) => mockSets[key].add(m));
      }),
      smembers: jest.fn(async (key) => Array.from(mockSets[key] || [])),
      expire: jest.fn(async () => {}),
      mget: jest.fn(async (keys) => keys.map((k) => mockStore[k] || null)),
      scan: jest.fn(async (cursor, ...args) => {
        if (cursor !== "0") return ["0", []];
        // Filter by MATCH pattern if provided
        const matchIdx = args.indexOf("MATCH");
        const pattern = matchIdx >= 0 ? args[matchIdx + 1] : null;
        let keys = Object.keys(mockStore);
        if (pattern) {
          const prefix = pattern.replace("*", "");
          keys = keys.filter((k) => k.startsWith(prefix));
        }
        return ["0", keys];
      }),
      multi: jest.fn(() => {
        const pipeline = {
          setex: jest.fn((...args) => {
            // Actually store the data so tests can read it back
            if (args.length >= 3) mockStore[args[0]] = args[2];
            return pipeline;
          }),
          sadd: jest.fn((...args) => {
            if (args.length >= 2) {
              const key = args[0];
              if (!mockSets[key]) mockSets[key] = new Set();
              for (let i = 1; i < args.length; i++) {
                mockSets[key].add(args[i]);
              }
            }
            return pipeline;
          }),
          expire: jest.fn().mockReturnThis(),
          exec: jest.fn(async () => []),
        };
        return pipeline;
      }),
      quit: jest.fn(async () => {}),
    };
    return mockRedisInstance;
  });
});

const mockSupabaseUpsert = jest.fn();
const mockSupabaseInsert = jest.fn();

jest.mock("../src/lib/supabase", () => ({
  getSupabase: () => ({
    from: (table) => {
      if (table === "conversations") {
        return {
          upsert: mockSupabaseUpsert.mockReturnValue({ error: null }),
        };
      }
      if (table === "leads") {
        return {
          insert: mockSupabaseInsert.mockReturnValue({ error: null }),
        };
      }
      return {};
    },
  }),
}));

const {
  ConversationManager,
  CONVERSATION_STATES,
} = require("../src/workflows/conversation-state");

describe("ConversationManager edge cases", () => {
  let manager;

  beforeEach(() => {
    mockStore = {};
    mockSets = {};
    jest.clearAllMocks();
    manager = new ConversationManager({
      tenantId: "test-tenant",
      redisUrl: "redis://localhost:6379",
    });
  });

  // ─────────────────── createConversation ───────────────────

  describe("createConversation", () => {
    test("handles phone number with only special chars", async () => {
      const conv = await manager.createConversation("+-() ", { name: "Test" });
      expect(conv.leadPhone).toBe(""); // normalizePhone strips all non-digits
      expect(conv.state).toBe(CONVERSATION_STATES.INIT);
    });

    test("handles empty leadData", async () => {
      const conv = await manager.createConversation("+56912345678", {});
      expect(conv.leadData).toEqual({});
    });

    test("handles null leadData", async () => {
      const conv = await manager.createConversation("+56912345678", null);
      expect(conv.leadData).toBeNull();
    });

    test("generates unique IDs for rapid consecutive calls", async () => {
      const ids = new Set();
      for (let i = 0; i < 100; i++) {
        const conv = await manager.createConversation(`+5691234000${i}`, {});
        ids.add(conv.id);
      }
      expect(ids.size).toBe(100);
    });

    test("sets correct initial state fields", async () => {
      const conv = await manager.createConversation("+56912345678", {
        name: "Ana",
      });
      expect(conv.state).toBe(CONVERSATION_STATES.INIT);
      expect(conv.messages).toEqual([]);
      expect(conv.currentQuestionIndex).toBe(0);
      expect(conv.score).toBeNull();
      expect(conv.firstResponseAt).toBeNull();
      expect(conv.completedAt).toBeNull();
      expect(conv.createdAt).toBeLessThanOrEqual(Date.now());
    });
  });

  // ─────────────────── getConversation ───────────────────

  describe("getConversation", () => {
    test("returns null for non-existent phone", async () => {
      const result = await manager.getConversation("+56900000000");
      expect(result).toBeNull();
    });

    test("handles corrupted JSON in Redis gracefully (returns null, deletes key)", async () => {
      const key = "stl:test-tenant:conv:56912345678";
      mockStore[key] = "not-valid-json{{{";

      const result = await manager.getConversation("+56912345678");
      expect(result).toBeNull();
      // Key should be deleted from Redis
      expect(mockRedisInstance.del).toHaveBeenCalledWith(key);
    });

    test("marks timed-out conversation as ABANDONED", async () => {
      const key = "stl:test-tenant:conv:56912345678";
      const conv = {
        id: "conv_1",
        leadPhone: "56912345678",
        state: CONVERSATION_STATES.QUALIFYING,
        messages: [],
        updatedAt: Date.now() - 60 * 60 * 1000, // 1 hour ago
        createdAt: Date.now() - 120 * 60 * 1000,
        createdDateLabel: "2026-01-01",
      };
      mockStore[key] = JSON.stringify(conv);

      const result = await manager.getConversation("+56912345678");
      expect(result.state).toBe(CONVERSATION_STATES.ABANDONED);
    });

    test("does NOT mark COMPLETE conversation as ABANDONED even if old", async () => {
      const key = "stl:test-tenant:conv:56912345678";
      const conv = {
        id: "conv_1",
        leadPhone: "56912345678",
        state: CONVERSATION_STATES.COMPLETE,
        messages: [],
        updatedAt: Date.now() - 60 * 60 * 1000,
        createdAt: Date.now() - 120 * 60 * 1000,
        completedAt: Date.now() - 60 * 60 * 1000,
        createdDateLabel: "2026-01-01",
      };
      mockStore[key] = JSON.stringify(conv);

      const result = await manager.getConversation("+56912345678");
      expect(result.state).toBe(CONVERSATION_STATES.COMPLETE);
    });

    test("handles Redis returning empty string", async () => {
      const key = "stl:test-tenant:conv:56912345678";
      mockStore[key] = "";
      mockRedisInstance.get.mockResolvedValueOnce("");

      const result = await manager.getConversation("+56912345678");
      // Empty string is falsy → returns null
      expect(result).toBeNull();
    });
  });

  // ─────────────────── getOrCreate ───────────────────

  describe("getOrCreate", () => {
    test("creates new conversation when none exists", async () => {
      const conv = await manager.getOrCreate("+56911111111", { name: "New" });
      expect(conv.state).toBe(CONVERSATION_STATES.INIT);
      expect(conv.leadData).toEqual({ name: "New" });
    });

    test("creates new conversation when existing is COMPLETE", async () => {
      const key = "stl:test-tenant:conv:56911111111";
      mockStore[key] = JSON.stringify({
        id: "conv_old",
        leadPhone: "56911111111",
        state: CONVERSATION_STATES.COMPLETE,
        messages: [],
        updatedAt: Date.now(),
        createdAt: Date.now() - 1000,
        createdDateLabel: "2026-01-01",
      });

      const conv = await manager.getOrCreate("+56911111111", { name: "New" });
      expect(conv.id).not.toBe("conv_old");
      expect(conv.state).toBe(CONVERSATION_STATES.INIT);
    });

    test("returns existing conversation when in QUALIFYING state", async () => {
      const key = "stl:test-tenant:conv:56911111111";
      mockStore[key] = JSON.stringify({
        id: "conv_active",
        leadPhone: "56911111111",
        state: CONVERSATION_STATES.QUALIFYING,
        messages: [{ role: "user", content: "Hola" }],
        updatedAt: Date.now(),
        createdAt: Date.now() - 1000,
        createdDateLabel: "2026-01-01",
      });

      const conv = await manager.getOrCreate("+56911111111", {
        name: "Existing",
      });
      expect(conv.id).toBe("conv_active");
      expect(conv.messages.length).toBe(1);
    });
  });

  // ─────────────────── updateState ───────────────────

  describe("updateState", () => {
    test("throws when conversation does not exist", async () => {
      await expect(
        manager.updateState("+56900000000", CONVERSATION_STATES.QUALIFYING),
      ).rejects.toThrow("Conversation not found");
    });

    test("sets completedAt when transitioning to COMPLETE", async () => {
      const key = "stl:test-tenant:conv:56912345678";
      mockStore[key] = JSON.stringify({
        id: "conv_1",
        leadPhone: "56912345678",
        state: CONVERSATION_STATES.QUALIFYING,
        messages: [],
        updatedAt: Date.now(),
        createdAt: Date.now() - 1000,
        createdDateLabel: "2026-01-01",
      });

      const result = await manager.updateState(
        "+56912345678",
        CONVERSATION_STATES.COMPLETE,
      );
      expect(result.completedAt).toBeTruthy();
      expect(result.state).toBe(CONVERSATION_STATES.COMPLETE);
    });

    test("triggers archival on ABANDONED state", async () => {
      const key = "stl:test-tenant:conv:56912345678";
      mockStore[key] = JSON.stringify({
        id: "conv_1",
        leadPhone: "56912345678",
        state: CONVERSATION_STATES.QUALIFYING,
        messages: [],
        updatedAt: Date.now(),
        createdAt: Date.now() - 1000,
        createdDateLabel: "2026-01-01",
      });

      await manager.updateState("+56912345678", CONVERSATION_STATES.ABANDONED);
      // Wait briefly for async archival
      await new Promise((r) => setTimeout(r, 50));
      expect(mockSupabaseUpsert).toHaveBeenCalled();
      expect(mockSupabaseInsert).toHaveBeenCalled();
    });

    test("does NOT trigger archival on non-terminal states", async () => {
      const key = "stl:test-tenant:conv:56912345678";
      mockStore[key] = JSON.stringify({
        id: "conv_1",
        leadPhone: "56912345678",
        state: CONVERSATION_STATES.INIT,
        messages: [],
        updatedAt: Date.now(),
        createdAt: Date.now() - 1000,
        createdDateLabel: "2026-01-01",
      });

      await manager.updateState("+56912345678", CONVERSATION_STATES.QUALIFYING);
      await new Promise((r) => setTimeout(r, 50));
      expect(mockSupabaseUpsert).not.toHaveBeenCalled();
    });
  });

  // ─────────────────── addMessage ───────────────────

  describe("addMessage", () => {
    test("throws when conversation does not exist", async () => {
      await expect(
        manager.addMessage("+56900000000", "user", "hi"),
      ).rejects.toThrow("Conversation not found");
    });

    test("tracks firstResponseAt only on first assistant message", async () => {
      const key = "stl:test-tenant:conv:56912345678";
      mockStore[key] = JSON.stringify({
        id: "conv_1",
        leadPhone: "56912345678",
        state: CONVERSATION_STATES.QUALIFYING,
        messages: [],
        firstResponseAt: null,
        updatedAt: Date.now(),
        createdAt: Date.now() - 1000,
        createdDateLabel: "2026-01-01",
      });

      // First assistant message sets firstResponseAt
      const conv1 = await manager.addMessage(
        "+56912345678",
        "assistant",
        "Hola",
      );
      expect(conv1.firstResponseAt).toBeTruthy();

      // Update store with first response time
      mockStore[key] = JSON.stringify(conv1);

      // Second assistant message does NOT update firstResponseAt
      const firstResponseAt = conv1.firstResponseAt;
      const conv2 = await manager.addMessage(
        "+56912345678",
        "assistant",
        "¿Cómo estás?",
      );
      expect(conv2.firstResponseAt).toBe(firstResponseAt);
    });

    test("does NOT set firstResponseAt for user messages", async () => {
      const key = "stl:test-tenant:conv:56912345678";
      mockStore[key] = JSON.stringify({
        id: "conv_1",
        leadPhone: "56912345678",
        state: CONVERSATION_STATES.QUALIFYING,
        messages: [],
        firstResponseAt: null,
        updatedAt: Date.now(),
        createdAt: Date.now() - 1000,
        createdDateLabel: "2026-01-01",
      });

      const conv = await manager.addMessage("+56912345678", "user", "Test");
      expect(conv.firstResponseAt).toBeNull();
    });

    test("handles very long message content", async () => {
      const key = "stl:test-tenant:conv:56912345678";
      mockStore[key] = JSON.stringify({
        id: "conv_1",
        leadPhone: "56912345678",
        state: CONVERSATION_STATES.QUALIFYING,
        messages: [],
        firstResponseAt: null,
        updatedAt: Date.now(),
        createdAt: Date.now() - 1000,
        createdDateLabel: "2026-01-01",
      });

      const longMsg = "x".repeat(50000);
      const conv = await manager.addMessage("+56912345678", "user", longMsg);
      expect(conv.messages[0].content.length).toBe(50000);
    });
  });

  // ─────────────────── archival ───────────────────

  describe("archiveToSupabase", () => {
    test("skips archival when tenantId is 'default'", async () => {
      const defaultManager = new ConversationManager({ tenantId: "default" });
      await defaultManager.archiveToSupabase({ id: "conv_1" });
      expect(mockSupabaseUpsert).not.toHaveBeenCalled();
    });

    test("handles missing conversation fields gracefully", async () => {
      await manager.archiveToSupabase({
        id: "conv_sparse",
        leadPhone: "+56900000000",
        state: "complete",
        createdAt: Date.now(),
        // Missing: leadData, qualificationData, score, messages, etc.
      });
      expect(mockSupabaseUpsert).toHaveBeenCalled();
    });

    test("does not throw when createdAt is missing (Invalid Date)", async () => {
      // Should catch the error internally and not propagate
      await expect(
        manager.archiveToSupabase({
          id: "conv_no_date",
          leadPhone: "+56900000000",
          state: "complete",
          // createdAt is missing → new Date(undefined).toISOString() throws
        }),
      ).resolves.not.toThrow();
    });

    test("handles Supabase error without throwing", async () => {
      mockSupabaseUpsert.mockReturnValueOnce({
        error: { message: "constraint violation" },
      });

      // Should not throw
      await manager.archiveToSupabase({
        id: "conv_err",
        leadPhone: "+56900000000",
        state: "complete",
        createdAt: Date.now(),
      });
    });
  });

  describe("archiveLeadToSupabase", () => {
    test("skips when tenantId is 'default'", async () => {
      const defaultManager = new ConversationManager({ tenantId: "default" });
      await defaultManager.archiveLeadToSupabase({ id: "conv_1" });
      expect(mockSupabaseInsert).not.toHaveBeenCalled();
    });

    test("handles duplicate lead silently", async () => {
      mockSupabaseInsert.mockReturnValueOnce({
        error: { message: "duplicate key value violates unique constraint" },
      });

      // Should not throw
      await manager.archiveLeadToSupabase({
        id: "conv_dup",
        leadPhone: "+56900000000",
        state: "complete",
        score: { score: "hot" },
      });
    });

    test("handles missing score gracefully", async () => {
      await manager.archiveLeadToSupabase({
        id: "conv_noscore",
        leadPhone: "+56900000000",
        state: "complete",
        leadData: { name: "Test" },
        // score is undefined
      });
      expect(mockSupabaseInsert).toHaveBeenCalled();
    });
  });

  // ─────────────────── isTimedOut ───────────────────

  describe("isTimedOut edge cases", () => {
    test("handles missing updatedAt (NaN comparison)", () => {
      const conv = { state: CONVERSATION_STATES.QUALIFYING };
      // Date.now() - undefined = NaN, NaN > X is false
      expect(manager.isTimedOut(conv)).toBe(false);
    });

    test("handles updatedAt = 0 (epoch)", () => {
      const conv = {
        state: CONVERSATION_STATES.QUALIFYING,
        updatedAt: 0,
      };
      expect(manager.isTimedOut(conv)).toBe(true);
    });

    test("handles future updatedAt", () => {
      const conv = {
        state: CONVERSATION_STATES.QUALIFYING,
        updatedAt: Date.now() + 60000, // 1 minute in the future
      };
      expect(manager.isTimedOut(conv)).toBe(false);
    });

    test("handles ABANDONED state (not COMPLETE, should time out)", () => {
      const conv = {
        state: CONVERSATION_STATES.ABANDONED,
        updatedAt: Date.now() - 60 * 60 * 1000,
      };
      expect(manager.isTimedOut(conv)).toBe(true);
    });
  });

  // ─────────────────── getDateLabel ───────────────────

  describe("getDateLabel", () => {
    test("returns YYYY-MM-DD format", () => {
      const result = manager.getDateLabel(Date.now(), "UTC");
      expect(result).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    test("handles invalid timezone gracefully", () => {
      expect(() => manager.getDateLabel(Date.now(), "Invalid/Zone")).toThrow();
    });

    test("handles epoch (0) timestamp", () => {
      const result = manager.getDateLabel(0, "UTC");
      expect(result).toBe("1970-01-01");
    });

    test("respects timezone for date boundary", () => {
      // Midnight UTC = still previous day in US timezones
      const midnight = new Date("2026-03-15T00:30:00Z").getTime();
      const utcLabel = manager.getDateLabel(midnight, "UTC");
      const nycLabel = manager.getDateLabel(midnight, "America/New_York");
      // NYC is UTC-4 or -5, so 00:30 UTC = 19:30 or 20:30 previous day
      expect(utcLabel).toBe("2026-03-15");
      expect(nycLabel).toBe("2026-03-14");
    });
  });

  // ─────────────────── getMetrics ───────────────────

  describe("getMetrics", () => {
    test("returns null when conversation does not exist", async () => {
      const result = await manager.getMetrics("+56900000000");
      expect(result).toBeNull();
    });

    test("returns null firstResponseTimeSeconds when no assistant response", async () => {
      const key = "stl:test-tenant:conv:56912345678";
      mockStore[key] = JSON.stringify({
        id: "conv_1",
        leadPhone: "56912345678",
        state: CONVERSATION_STATES.QUALIFYING,
        messages: [{ role: "user", content: "Hola" }],
        currentQuestionIndex: 0,
        firstResponseAt: null,
        createdAt: Date.now() - 5000,
        updatedAt: Date.now(),
        createdDateLabel: "2026-01-01",
      });

      const metrics = await manager.getMetrics("+56912345678");
      expect(metrics.firstResponseTimeSeconds).toBeNull();
      expect(metrics.isComplete).toBe(false);
    });

    test("computes duration for completed conversation", async () => {
      const now = Date.now();
      const key = "stl:test-tenant:conv:56912345678";
      mockStore[key] = JSON.stringify({
        id: "conv_1",
        leadPhone: "56912345678",
        state: CONVERSATION_STATES.COMPLETE,
        messages: [],
        currentQuestionIndex: 3,
        score: { score: "HOT" },
        firstResponseAt: now - 9000,
        createdAt: now - 10000,
        updatedAt: now,
        completedAt: now - 1000,
        createdDateLabel: "2026-01-01",
      });

      const metrics = await manager.getMetrics("+56912345678");
      expect(metrics.isComplete).toBe(true);
      expect(metrics.durationSeconds).toBe(9); // (completedAt - createdAt) / 1000
      expect(metrics.firstResponseTimeSeconds).toBe(1); // (firstResponseAt - createdAt) / 1000
      expect(metrics.score).toBe("HOT");
    });
  });

  // ─────────────────── normalizePhone ───────────────────

  describe("normalizePhone edge cases", () => {
    test("handles international format", () => {
      expect(manager.normalizePhone("+1 (555) 123-4567")).toBe("15551234567");
    });

    test("handles all-digits input unchanged", () => {
      expect(manager.normalizePhone("56912345678")).toBe("56912345678");
    });

    test("returns empty string for all-special-chars", () => {
      expect(manager.normalizePhone("+-()")).toBe("");
    });

    test("handles empty string", () => {
      expect(manager.normalizePhone("")).toBe("");
    });
  });

  // ─────────────────── close ───────────────────

  describe("close", () => {
    test("calls redis.quit", async () => {
      await manager.close();
      expect(mockRedisInstance.quit).toHaveBeenCalled();
    });
  });

  // ─────────────────── getAllConversations ───────────────────

  describe("getAllConversations", () => {
    test("returns empty array when no conversations exist", async () => {
      const result = await manager.getAllConversations();
      expect(result).toEqual([]);
    });

    test("filters out index keys from scan results", async () => {
      const convKey = "stl:test-tenant:conv:56912345678";
      const indexKey = "stl:test-tenant:conv:index:date:2026-01-01";
      mockStore[convKey] = JSON.stringify({
        id: "conv_1",
        leadPhone: "56912345678",
      });
      mockStore[indexKey] = "not-a-conversation";

      const result = await manager.getAllConversations();
      expect(result.length).toBe(1);
      expect(result[0].id).toBe("conv_1");
    });

    test("handles corrupted entries gracefully", async () => {
      const goodKey = "stl:test-tenant:conv:56911111111";
      const badKey = "stl:test-tenant:conv:56922222222";
      mockStore[goodKey] = JSON.stringify({ id: "conv_good" });
      mockStore[badKey] = "not-json!!!";

      const result = await manager.getAllConversations();
      expect(result.length).toBe(1);
      expect(result[0].id).toBe("conv_good");
    });
  });
});
