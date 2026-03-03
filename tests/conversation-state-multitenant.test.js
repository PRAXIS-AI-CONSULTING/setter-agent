/**
 * Tests for multi-tenant Redis namespace isolation in ConversationManager
 */

jest.mock("ioredis", () => {
  const store = {};
  const sets = {};

  return jest.fn().mockImplementation(() => ({
    get: jest.fn(async (key) => store[key] || null),
    setex: jest.fn(async (key, ttl, value) => {
      store[key] = value;
    }),
    del: jest.fn(async (key) => {
      delete store[key];
    }),
    sadd: jest.fn(async (key, ...members) => {
      if (!sets[key]) sets[key] = new Set();
      members.forEach((m) => sets[key].add(m));
    }),
    smembers: jest.fn(async (key) => Array.from(sets[key] || [])),
    expire: jest.fn(async () => {}),
    mget: jest.fn(async (keys) => keys.map((k) => store[k] || null)),
    scan: jest.fn(async (cursor) => {
      if (cursor !== "0") return ["0", []];
      const keys = Object.keys(store);
      return ["0", keys];
    }),
    multi: jest.fn(() => ({
      setex: jest.fn().mockReturnThis(),
      sadd: jest.fn().mockReturnThis(),
      expire: jest.fn().mockReturnThis(),
      exec: jest.fn(async function () {
        // The multi pipeline actually delegates to the underlying mock
        // For test simplicity, we store directly
        return [];
      }),
    })),
    quit: jest.fn(async () => {}),
    _store: store,
    _sets: sets,
  }));
});

jest.mock("../src/lib/supabase", () => ({
  getSupabase: () => {
    throw new Error("Missing SUPABASE_URL");
  },
}));

const {
  ConversationManager,
  CONVERSATION_STATES,
} = require("../src/workflows/conversation-state");

describe("ConversationManager multi-tenant isolation", () => {
  test("different tenants get different key prefixes", () => {
    const managerA = new ConversationManager({ tenantId: "tenant-a" });
    const managerB = new ConversationManager({ tenantId: "tenant-b" });

    expect(managerA.prefix).toBe("stl:tenant-a:conv:");
    expect(managerB.prefix).toBe("stl:tenant-b:conv:");
    expect(managerA.prefix).not.toBe(managerB.prefix);
  });

  test("default tenant ID when none provided", () => {
    const manager = new ConversationManager({});
    expect(manager.tenantId).toBe("default");
    expect(manager.prefix).toBe("stl:default:conv:");
  });

  test("custom prefix is tenant-scoped", () => {
    const manager = new ConversationManager({
      tenantId: "t1",
      prefix: "myapp:",
    });
    expect(manager.prefix).toBe("myapp:t1:conv:");
  });

  test("daily index prefix includes tenant ID", () => {
    const manager = new ConversationManager({ tenantId: "abc" });
    expect(manager.dailyIndexPrefix).toBe("stl:abc:conv:index:date:");
  });

  test("two tenants with same phone number produce different Redis keys", () => {
    const managerA = new ConversationManager({ tenantId: "tenant-a" });
    const managerB = new ConversationManager({ tenantId: "tenant-b" });

    const phone = "+56912345678";
    const normalized = phone.replace(/\D/g, "");

    const keyA = managerA.prefix + managerA.normalizePhone(phone);
    const keyB = managerB.prefix + managerB.normalizePhone(phone);

    expect(keyA).toBe(`stl:tenant-a:conv:${normalized}`);
    expect(keyB).toBe(`stl:tenant-b:conv:${normalized}`);
    expect(keyA).not.toBe(keyB);
  });

  test("generateId creates unique conversation IDs", () => {
    const manager = new ConversationManager({ tenantId: "t1" });
    const id1 = manager.generateId();
    const id2 = manager.generateId();
    expect(id1).not.toBe(id2);
    expect(id1).toMatch(/^conv_\d+_/);
  });

  test("normalizePhone strips non-digits", () => {
    const manager = new ConversationManager({ tenantId: "t1" });
    expect(manager.normalizePhone("+56 9 1234 5678")).toBe("56912345678");
    expect(manager.normalizePhone("(569) 123-4567")).toBe("5691234567");
  });

  test("isTimedOut returns false for COMPLETE state", () => {
    const manager = new ConversationManager({
      tenantId: "t1",
      timeoutMinutes: 1,
    });
    const conversation = {
      state: CONVERSATION_STATES.COMPLETE,
      updatedAt: Date.now() - 120000, // 2 minutes ago
    };
    expect(manager.isTimedOut(conversation)).toBe(false);
  });

  test("isTimedOut returns true when exceeded timeout", () => {
    const manager = new ConversationManager({
      tenantId: "t1",
      timeoutMinutes: 1,
    });
    const conversation = {
      state: CONVERSATION_STATES.QUALIFYING,
      updatedAt: Date.now() - 120000,
    };
    expect(manager.isTimedOut(conversation)).toBe(true);
  });
});
