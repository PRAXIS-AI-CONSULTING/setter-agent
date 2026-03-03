/**
 * Tests for multi-tenant index.js utility functions and deduplication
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
      qualificationEngine: { processMessage: jest.fn(), close: jest.fn() },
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

// Mock express listen to prevent server from actually starting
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
  // Copy static methods from actual express
  Object.assign(mockExpress, actual);
  return mockExpress;
});

describe("index.js internals", () => {
  let internals;

  beforeAll(() => {
    internals = require("../src/index")._internals;
  });

  describe("isDuplicateEvent", () => {
    beforeEach(() => {
      internals.processedEvents.clear();
    });

    test("returns false for first occurrence", () => {
      expect(internals.isDuplicateEvent("test:event:1")).toBe(false);
    });

    test("returns true for duplicate occurrence", () => {
      internals.isDuplicateEvent("test:event:2");
      expect(internals.isDuplicateEvent("test:event:2")).toBe(true);
    });

    test("returns false for null/undefined keys", () => {
      expect(internals.isDuplicateEvent(null)).toBe(false);
      expect(internals.isDuplicateEvent(undefined)).toBe(false);
      expect(internals.isDuplicateEvent("")).toBe(false);
    });

    test("tenant-scoped keys prevent cross-tenant collisions", () => {
      const keyA = "acme:wa:msg1:phone1";
      const keyB = "beta:wa:msg1:phone1";

      internals.isDuplicateEvent(keyA);
      // Same event from different tenant should NOT be duplicate
      expect(internals.isDuplicateEvent(keyB)).toBe(false);
    });
  });

  describe("maskPhone", () => {
    test("masks phone numbers", () => {
      expect(internals.maskPhone("+56912345678")).toBe("+56***78");
      expect(internals.maskPhone("")).toBe("unknown");
      expect(internals.maskPhone(null)).toBe("unknown");
    });

    test("handles short numbers", () => {
      expect(internals.maskPhone("1234")).toBe("***1234");
    });
  });

  describe("sanitizeLogText", () => {
    test("truncates long text", () => {
      const long = "a".repeat(200);
      const result = internals.sanitizeLogText(long);
      expect(result.length).toBeLessThanOrEqual(123); // 120 + "..."
    });

    test("collapses whitespace", () => {
      expect(internals.sanitizeLogText("hello   world\n\tfoo")).toBe(
        "hello world foo",
      );
    });

    test("handles non-string input", () => {
      expect(internals.sanitizeLogText(null)).toBe("");
      expect(internals.sanitizeLogText(42)).toBe("");
    });
  });

  describe("resolveLeadName", () => {
    test("returns string name when available", () => {
      expect(internals.resolveLeadName({ name: "Juan Pérez" })).toBe(
        "Juan Pérez",
      );
    });

    test("combines first and last name", () => {
      expect(
        internals.resolveLeadName({ name: { first: "Juan", last: "Pérez" } }),
      ).toBe("Juan Pérez");
    });

    test("uses firstName/lastName fallback", () => {
      expect(
        internals.resolveLeadName({ firstName: "Ana", lastName: "López" }),
      ).toBe("Ana López");
    });

    test("returns 'Lead' as default", () => {
      expect(internals.resolveLeadName({})).toBe("Lead");
      expect(internals.resolveLeadName(null)).toBe("Lead");
    });
  });

  describe("parseFacebookLead", () => {
    test("parses valid Facebook lead payload", () => {
      const body = {
        entry: [
          {
            changes: [
              {
                value: {
                  leadgen_id: "lead-123",
                  form_id: "form-1",
                  field_data: [
                    { name: "full_name", values: ["Test User"] },
                    { name: "email", values: ["test@example.com"] },
                    { name: "phone_number", values: ["+56912345678"] },
                  ],
                },
              },
            ],
          },
        ],
      };

      const result = internals.parseFacebookLead(body);
      expect(result).toMatchObject({
        leadId: "lead-123",
        name: "Test User",
        email: "test@example.com",
        phone: "+56912345678",
      });
    });

    test("returns null for empty payload", () => {
      expect(internals.parseFacebookLead({})).toBeNull();
      expect(internals.parseFacebookLead({ entry: [] })).toBeNull();
    });
  });

  describe("parseCalendarWebhook", () => {
    test("parses Calendly invitee.created event", () => {
      const payload = {
        event: "invitee.created",
        payload: {
          scheduled_event: {
            id: "booking-1",
            start_time: "2026-03-01T10:00:00Z",
          },
          invitee: {
            name: "Juan",
            email: "juan@test.com",
            phone_number: "+56912345678",
          },
          event_type: { name: "Consulta" },
        },
      };

      const result = internals.parseCalendarWebhook(payload, "calendly");
      expect(result).toMatchObject({
        bookingId: "booking-1",
        phone: "+56912345678",
        email: "juan@test.com",
        name: "Juan",
      });
    });

    test("returns null for non-invitee.created events", () => {
      expect(
        internals.parseCalendarWebhook({ event: "other" }, "calendly"),
      ).toBeNull();
    });
  });

  describe("formatDate", () => {
    test("formats ISO date in Spanish", () => {
      const result = internals.formatDate("2026-03-15T14:30:00Z");
      expect(typeof result).toBe("string");
      expect(result.length).toBeGreaterThan(0);
    });
  });
});
