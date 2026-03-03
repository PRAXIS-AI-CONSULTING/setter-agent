/**
 * Edge-case tests for index.js utility functions, parsers, and deduplication
 * Focuses on malformed input, null guards, boundary conditions, and reliability
 */

jest.mock("ioredis", () => {
  return jest.fn().mockImplementation(() => ({
    ping: jest.fn(async () => "PONG"),
    quit: jest.fn(async () => {}),
  }));
});

// Mock supabase to prevent connection errors
jest.mock("../src/lib/supabase", () => ({
  getSupabase: () => {
    throw new Error("Missing SUPABASE_URL");
  },
}));

// Mock TenantService
jest.mock("../src/services/tenant-service", () => {
  return jest.fn().mockImplementation(() => ({
    getTenantBySlug: jest.fn(),
    getTenantById: jest.fn(),
    getAllActiveTenants: jest.fn(),
    createTenant: jest.fn(),
    clearCache: jest.fn(),
  }));
});

// Mock TenantServicesFactory
jest.mock("../src/services/tenant-services-factory", () => {
  return jest.fn().mockImplementation(() => ({
    getServicesForTenant: jest.fn(() => ({
      qualificationEngine: {
        processMessage: jest.fn(),
        close: jest.fn(),
        conversationManager: { updateState: jest.fn() },
        getConversation: jest.fn(),
        getSummary: jest.fn(),
        getMetrics: jest.fn(),
      },
      whatsapp: { sendText: jest.fn() },
      twilio: { sendSMS: jest.fn(), isConfigured: false },
      hubspot: { upsertContact: jest.fn() },
      pipedrive: { createPerson: jest.fn() },
      alerts: { sendHotLeadAlert: jest.fn() },
      crmProvider: "hubspot",
      calendarProvider: "calendly",
    })),
    clearCache: jest.fn(),
  }));
});

// Mock admin router
jest.mock("../src/routes/admin", () => {
  const express = require("express");
  const r = express.Router();
  r.setTenantService = jest.fn();
  return r;
});

// Mock express listen
const mockListen = jest.fn((port, cb) => {
  if (cb) cb();
});
jest.mock("express", () => {
  const actual = jest.requireActual("express");
  const mockExpress = (...args) => {
    const app = actual(...args);
    app.listen = mockListen;
    return app;
  };
  Object.assign(mockExpress, actual);
  return mockExpress;
});

describe("Edge cases: index.js internals", () => {
  let internals;

  beforeAll(() => {
    internals = require("../src/index")._internals;
  });

  // ─────────────────────────── formatDate ───────────────────────────

  describe("formatDate edge cases", () => {
    test("handles null input (epoch date)", () => {
      const result = internals.formatDate(null);
      // new Date(null) → epoch (Jan 1 1970) - should not throw
      expect(typeof result).toBe("string");
      expect(result.length).toBeGreaterThan(0);
    });

    test("handles undefined input gracefully", () => {
      const result = internals.formatDate(undefined);
      // new Date(undefined) → Invalid Date → toLocaleDateString returns "Invalid Date"
      expect(typeof result).toBe("string");
    });

    test("handles empty string", () => {
      const result = internals.formatDate("");
      expect(typeof result).toBe("string");
    });

    test("handles garbage string", () => {
      const result = internals.formatDate("not-a-date");
      expect(typeof result).toBe("string");
    });

    test("handles numeric timestamp", () => {
      const result = internals.formatDate(1709251200000);
      expect(typeof result).toBe("string");
      expect(result.length).toBeGreaterThan(0);
    });

    test("handles ISO date with timezone offset", () => {
      const result = internals.formatDate("2026-03-15T14:30:00-05:00");
      expect(typeof result).toBe("string");
      expect(result.length).toBeGreaterThan(0);
    });
  });

  // ─────────────────────────── parseCalendarWebhook ───────────────────────────

  describe("parseCalendarWebhook edge cases", () => {
    test("calcom: returns null when CalComClient.parseWebhook returns null", () => {
      const result = internals.parseCalendarWebhook({}, "calcom");
      // CalComClient.parseWebhook({}) should return null for no triggerEvent
      expect(result).toBeNull();
    });

    test("calcom: handles cal.com provider string", () => {
      const result = internals.parseCalendarWebhook({}, "cal.com");
      expect(result).toBeNull();
    });

    test("calendly: returns null for missing payload", () => {
      expect(internals.parseCalendarWebhook(null, "calendly")).toBeNull();
      expect(internals.parseCalendarWebhook(undefined, "calendly")).toBeNull();
    });

    test("calendly: returns null when event is invitee.created but no phone", () => {
      const payload = {
        event: "invitee.created",
        payload: {
          scheduled_event: { id: "b1", start_time: "2026-01-01T10:00:00Z" },
          invitee: {
            name: "No Phone",
            email: "nophone@test.com",
            questions_and_answers: [],
          },
        },
      };
      expect(internals.parseCalendarWebhook(payload, "calendly")).toBeNull();
    });

    test("calendly: finds phone from questions_and_answers with Spanish label", () => {
      const payload = {
        event: "invitee.created",
        payload: {
          scheduled_event: { id: "b2", start_time: "2026-01-01T10:00:00Z" },
          invitee: {
            name: "Maria",
            email: "maria@test.com",
            questions_and_answers: [
              { question: "¿Cuál es tu teléfono?", answer: "+56999887766" },
            ],
          },
        },
      };
      const result = internals.parseCalendarWebhook(payload, "calendly");
      expect(result).not.toBeNull();
      expect(result.phone).toBe("+56999887766");
    });

    test("calendly: handles invitee.canceled event", () => {
      const payload = {
        event: "invitee.canceled",
        payload: {
          scheduled_event: { uri: "evt-1", start_time: "2026-01-01T10:00:00Z" },
          invitee: { phone_number: "+56911111111", name: "Lead" },
        },
      };
      const result = internals.parseCalendarWebhook(payload, "calendly");
      expect(result).not.toBeNull();
      expect(result.status).toBe("cancelled");
    });

    test("calendly: handles missing questions_and_answers gracefully", () => {
      const payload = {
        event: "invitee.created",
        payload: {
          scheduled_event: { id: "b3" },
          invitee: {
            name: "Test",
            phone_number: "+56911112222",
          },
        },
      };
      const result = internals.parseCalendarWebhook(payload, "calendly");
      expect(result).not.toBeNull();
      expect(result.phone).toBe("+56911112222");
    });

    test("unknown provider falls through to calendly logic", () => {
      const payload = { event: "invitee.created", payload: { invitee: {} } };
      const result = internals.parseCalendarWebhook(
        payload,
        "unknown-provider",
      );
      // No phone → null
      expect(result).toBeNull();
    });
  });

  // ─────────────────────────── parseFacebookLead ───────────────────────────

  describe("parseFacebookLead edge cases", () => {
    test("handles entry with no changes", () => {
      expect(internals.parseFacebookLead({ entry: [{}] })).toBeNull();
    });

    test("handles entry[0] being undefined", () => {
      expect(internals.parseFacebookLead({ entry: [undefined] })).toBeNull();
    });

    test("handles changes with no value", () => {
      const body = { entry: [{ changes: [{}] }] };
      expect(internals.parseFacebookLead(body)).toBeNull();
    });

    test("handles missing field_data gracefully", () => {
      const body = {
        entry: [
          {
            changes: [
              {
                value: { leadgen_id: "lead-x" },
              },
            ],
          },
        ],
      };
      const result = internals.parseFacebookLead(body);
      expect(result).not.toBeNull();
      expect(result.leadId).toBe("lead-x");
      expect(result.name).toBeUndefined();
      expect(result.phone).toBeUndefined();
    });

    test("handles field_data with empty values arrays", () => {
      const body = {
        entry: [
          {
            changes: [
              {
                value: {
                  leadgen_id: "lead-y",
                  field_data: [
                    { name: "full_name", values: [] },
                    { name: "phone_number", values: [] },
                  ],
                },
              },
            ],
          },
        ],
      };
      const result = internals.parseFacebookLead(body);
      expect(result.name).toBeUndefined();
      expect(result.phone).toBeUndefined();
    });

    test("handles non-object input without throwing", () => {
      expect(internals.parseFacebookLead(null)).toBeNull();
      expect(internals.parseFacebookLead("string")).toBeNull();
      expect(internals.parseFacebookLead(42)).toBeNull();
    });
  });

  // ─────────────────────────── resolveLeadName ───────────────────────────

  describe("resolveLeadName edge cases", () => {
    test("returns 'Lead' for undefined", () => {
      expect(internals.resolveLeadName(undefined)).toBe("Lead");
    });

    test("trims whitespace-only string name", () => {
      // name = "   " → trim() → "" → falsy → falls through
      expect(internals.resolveLeadName({ name: "   " })).toBe("Lead");
    });

    test("handles name object with only first name", () => {
      expect(internals.resolveLeadName({ name: { first: "Ana" } })).toBe("Ana");
    });

    test("handles name object with only last name", () => {
      expect(internals.resolveLeadName({ name: { last: "García" } })).toBe(
        "García",
      );
    });

    test("handles empty name object", () => {
      // name.first and name.last are both undefined → "" trimmed → falls to firstName
      expect(internals.resolveLeadName({ name: {} })).toBe("Lead");
    });

    test("handles firstName without lastName", () => {
      expect(internals.resolveLeadName({ firstName: "Carlos" })).toBe("Carlos");
    });

    test("handles numeric name gracefully", () => {
      // typeof 42 !== "string" → falls through string check
      // 42.first is undefined → falls through name.first check
      // leadData.firstName is undefined → returns "Lead"
      expect(internals.resolveLeadName({ name: 42 })).toBe("Lead");
    });
  });

  // ─────────────────────────── isDuplicateEvent ───────────────────────────

  describe("isDuplicateEvent edge cases", () => {
    beforeEach(() => {
      internals.processedEvents.clear();
    });

    test("handles very long event keys", () => {
      const longKey = "a".repeat(10000);
      expect(internals.isDuplicateEvent(longKey)).toBe(false);
      expect(internals.isDuplicateEvent(longKey)).toBe(true);
    });

    test("handles special characters in keys", () => {
      const key = "tenant:wa:msg\n\t\0:+569";
      expect(internals.isDuplicateEvent(key)).toBe(false);
      expect(internals.isDuplicateEvent(key)).toBe(true);
    });

    test("cleans up expired entries during check", () => {
      // Manually insert an expired entry
      internals.processedEvents.set("old-key", Date.now() - 20 * 60 * 1000);
      expect(internals.processedEvents.has("old-key")).toBe(true);

      // Check a new key, which triggers cleanup
      internals.isDuplicateEvent("new-key");
      expect(internals.processedEvents.has("old-key")).toBe(false);
    });

    test("does not clean up non-expired entries", () => {
      internals.processedEvents.set("fresh-key", Date.now());
      internals.isDuplicateEvent("another-key");
      expect(internals.processedEvents.has("fresh-key")).toBe(true);
    });

    test("re-allows key after manual deletion (simulating TTL expiry)", () => {
      internals.isDuplicateEvent("reuse-key");
      expect(internals.isDuplicateEvent("reuse-key")).toBe(true);

      internals.processedEvents.delete("reuse-key");
      expect(internals.isDuplicateEvent("reuse-key")).toBe(false);
    });

    test("handles numeric 0 as falsy key (returns false)", () => {
      expect(internals.isDuplicateEvent(0)).toBe(false);
    });

    test("evicts oldest entries when size cap is exceeded", () => {
      const maxSize = internals.EVENT_DEDUP_MAX_SIZE;

      // Fill to max size
      for (let i = 0; i < maxSize; i++) {
        internals.isDuplicateEvent(`fill-key-${i}`);
      }
      expect(internals.processedEvents.size).toBe(maxSize);

      // Add one more — should evict oldest
      internals.isDuplicateEvent("overflow-key");
      expect(internals.processedEvents.size).toBeLessThanOrEqual(maxSize);
      expect(internals.processedEvents.has("overflow-key")).toBe(true);
    });
  });

  // ─────────────────────────── maskPhone ───────────────────────────

  describe("maskPhone edge cases", () => {
    test("handles undefined", () => {
      expect(internals.maskPhone(undefined)).toBe("unknown");
    });

    test("handles numeric input (not string)", () => {
      const result = internals.maskPhone(56912345678);
      expect(result).toBe("+56***78");
    });

    test("handles phone with only special chars (no digits)", () => {
      expect(internals.maskPhone("+-()")).toBe("unknown");
    });

    test("handles single digit", () => {
      expect(internals.maskPhone("5")).toBe("***5");
    });

    test("handles boolean false", () => {
      expect(internals.maskPhone(false)).toBe("unknown");
    });

    test("handles exactly 5 digits (boundary)", () => {
      const result = internals.maskPhone("12345");
      expect(result).toBe("+12***45");
    });
  });

  // ─────────────────────────── sanitizeLogText ───────────────────────────

  describe("sanitizeLogText edge cases", () => {
    test("handles empty string", () => {
      expect(internals.sanitizeLogText("")).toBe("");
    });

    test("handles undefined", () => {
      expect(internals.sanitizeLogText(undefined)).toBe("");
    });

    test("handles boolean", () => {
      expect(internals.sanitizeLogText(true)).toBe("");
    });

    test("handles object", () => {
      expect(internals.sanitizeLogText({ text: "hi" })).toBe("");
    });

    test("respects custom maxLength", () => {
      const text = "hello world this is a test";
      const result = internals.sanitizeLogText(text, 10);
      expect(result).toBe("hello worl...");
    });

    test("handles text exactly at maxLength", () => {
      const text = "a".repeat(120);
      const result = internals.sanitizeLogText(text);
      expect(result).toBe(text); // exactly 120, no truncation
    });

    test("handles text one over maxLength", () => {
      const text = "a".repeat(121);
      const result = internals.sanitizeLogText(text);
      expect(result).toBe("a".repeat(120) + "...");
    });

    test("collapses mixed whitespace before measuring length", () => {
      // 60 chars + lots of whitespace → should collapse to short string
      const text = "hi" + " ".repeat(200) + "there";
      expect(internals.sanitizeLogText(text)).toBe("hi there");
    });
  });

  // ─────────────────────────── verifySharedWebhookSecret ───────────────────────────

  describe("verifySharedWebhookSecret edge cases", () => {
    test("returns false when expectedSecret is empty string", () => {
      const req = { headers: { "x-webhook-secret": "some-secret" } };
      expect(internals.verifySharedWebhookSecret(req, "", "Test")).toBe(false);
    });

    test("returns false when header is missing", () => {
      const req = { headers: {} };
      expect(internals.verifySharedWebhookSecret(req, "secret", "Test")).toBe(
        false,
      );
    });

    test("returns false for mismatched secrets", () => {
      const req = { headers: { "x-webhook-secret": "wrong" } };
      expect(internals.verifySharedWebhookSecret(req, "right", "Test")).toBe(
        false,
      );
    });

    test("returns true for matching secrets", () => {
      const req = { headers: { "x-webhook-secret": "correct-secret" } };
      expect(
        internals.verifySharedWebhookSecret(req, "correct-secret", "Test"),
      ).toBe(true);
    });

    test("handles null expectedSecret", () => {
      const req = { headers: { "x-webhook-secret": "any" } };
      expect(internals.verifySharedWebhookSecret(req, null, "Test")).toBe(
        false,
      );
    });

    test("handles undefined expectedSecret", () => {
      const req = { headers: { "x-webhook-secret": "any" } };
      expect(internals.verifySharedWebhookSecret(req, undefined, "Test")).toBe(
        false,
      );
    });
  });

  // ─────────────────────────── verifyMetaWebhookSignature ───────────────────────────

  describe("verifyMetaWebhookSignature edge cases", () => {
    const originalEnv = { ...process.env };

    afterEach(() => {
      process.env = { ...originalEnv };
    });

    test("returns true when validation is disabled", () => {
      process.env.WEBHOOK_VALIDATE_SIGNATURES = "false";
      const req = { headers: {} };
      expect(internals.verifyMetaWebhookSignature(req, {}, "Meta", "")).toBe(
        true,
      );
    });

    test("returns false when validation enabled but no secret configured", () => {
      process.env.WEBHOOK_VALIDATE_SIGNATURES = "true";
      delete process.env.META_APP_SECRET;
      delete process.env.WHATSAPP_APP_SECRET;
      delete process.env.FACEBOOK_APP_SECRET;

      const req = { headers: {}, body: {} };
      expect(internals.verifyMetaWebhookSignature(req, {}, "Meta", "")).toBe(
        false,
      );
    });
  });
});
