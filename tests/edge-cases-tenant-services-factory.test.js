/**
 * Edge-case tests for TenantServicesFactory
 * Focuses on cache TTL expiry, connection lifecycle, null config/secrets
 */

const mockClose = jest.fn();
const mockStopScheduler = jest.fn();

jest.mock("../src/workflows/qualification-engine", () => {
  return jest.fn().mockImplementation((config) => ({
    config,
    conversationManager: { tenantId: config.tenantId },
    processMessage: jest.fn(),
    close: mockClose,
  }));
});

jest.mock("../src/integrations/messaging/whatsapp", () => {
  return jest.fn().mockImplementation((config) => ({
    config,
    sendText: jest.fn(),
  }));
});

jest.mock("../src/integrations/messaging/twilio", () => {
  return jest.fn().mockImplementation((config) => ({
    config,
    isConfigured: !!config.accountSid,
    sendSMS: jest.fn(),
  }));
});

jest.mock("../src/integrations/crm/hubspot", () => {
  return jest.fn().mockImplementation((config) => ({
    config,
    upsertContact: jest.fn(),
  }));
});

jest.mock("../src/integrations/crm/pipedrive", () => {
  return jest.fn().mockImplementation((config) => ({
    config,
    createPerson: jest.fn(),
  }));
});

jest.mock("../src/integrations/crm/gohighlevel", () => {
  return jest.fn().mockImplementation((config) => ({
    config,
    isConfigured: true,
    upsertContact: jest.fn(),
  }));
});

jest.mock("../src/integrations/calendar/booking-manager", () => {
  return jest.fn().mockImplementation((config) => ({
    config,
    getAvailableSlots: jest.fn(),
  }));
});

jest.mock("../src/workflows/reminder-engine", () => {
  return jest.fn().mockImplementation(() => ({
    startPolling: jest.fn(),
    stopPolling: jest.fn(),
    close: jest.fn(),
    scheduleReminders: jest.fn(),
  }));
});

jest.mock("../src/workflows/nurture-engine", () => {
  return jest.fn().mockImplementation(() => ({
    startPolling: jest.fn(),
    stopPolling: jest.fn(),
    close: jest.fn(),
    startSequence: jest.fn(),
  }));
});

jest.mock("../src/workflows/noshow-handler", () => {
  return jest.fn().mockImplementation(() => ({
    startPolling: jest.fn(),
    stopPolling: jest.fn(),
    detectNoShows: jest.fn(),
  }));
});

jest.mock("../src/workflows/alerts", () => {
  return jest.fn().mockImplementation((config) => ({
    config,
    sendHotLeadAlert: jest.fn(),
    startDailySummaryScheduler: jest.fn(),
    startWeeklySummaryScheduler: jest.fn(),
    stopDailySummaryScheduler: mockStopScheduler,
    stopWeeklySummaryScheduler: mockStopScheduler,
  }));
});

const TenantServicesFactory = require("../src/services/tenant-services-factory");

describe("TenantServicesFactory edge cases", () => {
  let factory;

  beforeEach(() => {
    factory = new TenantServicesFactory();
    jest.clearAllMocks();
  });

  // ─────────────────── Cache TTL expiry ───────────────────

  describe("cache TTL behavior", () => {
    const tenant = {
      id: "uuid-a",
      slug: "acme",
      config: { company: { industry: "dental" } },
      secrets: { whatsapp_api_key: "key-a" },
    };

    test("returns cached services within TTL", () => {
      const first = factory.getServicesForTenant(tenant);
      const second = factory.getServicesForTenant(tenant);
      expect(first).toBe(second);
    });

    test("rebuilds services after TTL expires", () => {
      const first = factory.getServicesForTenant(tenant);

      // Manually expire cache
      const cached = factory.cache.get(tenant.id);
      cached.ts = Date.now() - 11 * 60 * 1000; // 11 minutes (past 10-min TTL)

      const second = factory.getServicesForTenant(tenant);
      expect(first).not.toBe(second);
    });

    test("closes old services when cache expires", () => {
      factory.getServicesForTenant(tenant);

      // Expire cache
      const cached = factory.cache.get(tenant.id);
      cached.ts = Date.now() - 11 * 60 * 1000;

      factory.getServicesForTenant(tenant);
      expect(mockClose).toHaveBeenCalled();
      expect(mockStopScheduler).toHaveBeenCalled();
    });
  });

  // ─────────────────── Null/empty config/secrets ───────────────────

  describe("null and empty config/secrets", () => {
    test("handles null config", () => {
      const tenant = {
        id: "uuid-null-config",
        slug: "null-config",
        config: null,
        secrets: { whatsapp_api_key: "key" },
      };

      const services = factory.getServicesForTenant(tenant);
      expect(services).toBeDefined();
      expect(services.crmProvider).toBe("hubspot"); // default
      expect(services.calendarProvider).toBe("calendly"); // default
    });

    test("handles null secrets", () => {
      const tenant = {
        id: "uuid-null-secrets",
        slug: "null-secrets",
        config: { company: { industry: "tech" } },
        secrets: null,
      };

      const services = factory.getServicesForTenant(tenant);
      expect(services).toBeDefined();
      expect(services.whatsapp.config.apiKey).toBeUndefined();
    });

    test("handles both null", () => {
      const tenant = {
        id: "uuid-both-null",
        slug: "both-null",
        config: null,
        secrets: null,
      };

      expect(() => factory.getServicesForTenant(tenant)).not.toThrow();
    });

    test("handles undefined config", () => {
      const tenant = { id: "uuid-undef", slug: "undef" };

      const services = factory.getServicesForTenant(tenant);
      expect(services).toBeDefined();
    });

    test("handles empty objects", () => {
      const tenant = {
        id: "uuid-empty",
        slug: "empty",
        config: {},
        secrets: {},
      };

      const services = factory.getServicesForTenant(tenant);
      expect(services.crmProvider).toBe("hubspot");
      expect(services.calendarProvider).toBe("calendly");
    });
  });

  // ─────────────────── CRM/Calendar provider resolution ───────────────────

  describe("provider resolution", () => {
    test("normalizes CRM provider to lowercase", () => {
      const tenant = {
        id: "uuid-upper",
        slug: "upper",
        config: { crm: { provider: "HUBSPOT" } },
        secrets: {},
      };
      const services = factory.getServicesForTenant(tenant);
      expect(services.crmProvider).toBe("hubspot");
    });

    test("normalizes calendar provider to lowercase", () => {
      const tenant = {
        id: "uuid-cal",
        slug: "cal",
        config: { calendar: { provider: "CalCom" } },
        secrets: {},
      };
      const services = factory.getServicesForTenant(tenant);
      expect(services.calendarProvider).toBe("calcom");
    });

    test("handles Pipedrive domain from config", () => {
      const tenant = {
        id: "uuid-pd",
        slug: "pd",
        config: {
          crm: {
            provider: "pipedrive",
            pipedrive: { domain: "custom.pipedrive.com" },
          },
        },
        secrets: { pipedrive_api_key: "pd-key" },
      };

      const services = factory.getServicesForTenant(tenant);
      expect(services.pipedrive.config.domain).toBe("custom.pipedrive.com");
    });

    test("falls back to default Pipedrive domain", () => {
      const tenant = {
        id: "uuid-pd2",
        slug: "pd2",
        config: { crm: { provider: "pipedrive" } },
        secrets: { pipedrive_api_key: "pd-key" },
      };

      const services = factory.getServicesForTenant(tenant);
      expect(services.pipedrive.config.domain).toBe("api.pipedrive.com");
    });
  });

  // ─────────────────── invalidate ───────────────────

  describe("invalidate", () => {
    test("closes services before removing from cache", () => {
      const tenant = {
        id: "uuid-inv",
        slug: "inv",
        config: {},
        secrets: {},
      };

      factory.getServicesForTenant(tenant);
      factory.invalidate("uuid-inv");

      expect(mockClose).toHaveBeenCalled();
      expect(factory.cache.has("uuid-inv")).toBe(false);
    });

    test("does nothing when tenant not in cache", () => {
      expect(() => factory.invalidate("nonexistent-id")).not.toThrow();
      expect(mockClose).not.toHaveBeenCalled();
    });
  });

  // ─────────────────── clearCache ───────────────────

  describe("clearCache", () => {
    test("closes all services for all tenants", () => {
      factory.getServicesForTenant({
        id: "uuid-1",
        slug: "a",
        config: {},
        secrets: {},
      });
      factory.getServicesForTenant({
        id: "uuid-2",
        slug: "b",
        config: {},
        secrets: {},
      });

      factory.clearCache();

      // close should be called twice (once per tenant)
      expect(mockClose).toHaveBeenCalledTimes(2);
      expect(factory.cache.size).toBe(0);
    });

    test("is safe to call on empty cache", () => {
      expect(() => factory.clearCache()).not.toThrow();
    });
  });

  // ─────────────────── closeServices error handling ───────────────────

  describe("closeServices error handling", () => {
    test("does not throw when close() throws", () => {
      mockClose.mockImplementationOnce(() => {
        throw new Error("Redis connection already closed");
      });

      const tenant = {
        id: "uuid-err",
        slug: "err",
        config: {},
        secrets: {},
      };

      factory.getServicesForTenant(tenant);
      expect(() => factory.invalidate("uuid-err")).not.toThrow();
    });

    test("handles null services gracefully", () => {
      expect(() => factory.closeServices(null)).not.toThrow();
      expect(() => factory.closeServices(undefined)).not.toThrow();
      expect(() => factory.closeServices({})).not.toThrow();
    });
  });

  // ─────────────────── Tenant isolation ───────────────────

  describe("tenant isolation", () => {
    test("different tenants get different WhatsApp clients", () => {
      const tenantA = {
        id: "uuid-iso-a",
        slug: "a",
        config: {},
        secrets: { whatsapp_api_key: "key-a" },
      };
      const tenantB = {
        id: "uuid-iso-b",
        slug: "b",
        config: {},
        secrets: { whatsapp_api_key: "key-b" },
      };

      const servA = factory.getServicesForTenant(tenantA);
      const servB = factory.getServicesForTenant(tenantB);

      expect(servA.whatsapp.config.apiKey).toBe("key-a");
      expect(servB.whatsapp.config.apiKey).toBe("key-b");
      expect(servA.whatsapp).not.toBe(servB.whatsapp);
    });

    test("different tenants get different qualification engines", () => {
      const tenantA = {
        id: "uuid-qe-a",
        slug: "a",
        config: {},
        secrets: {},
      };
      const tenantB = {
        id: "uuid-qe-b",
        slug: "b",
        config: {},
        secrets: {},
      };

      const servA = factory.getServicesForTenant(tenantA);
      const servB = factory.getServicesForTenant(tenantB);

      expect(servA.qualificationEngine.config.tenantId).toBe("uuid-qe-a");
      expect(servB.qualificationEngine.config.tenantId).toBe("uuid-qe-b");
    });
  });

  // ─────────────────── Secrets resolution ───────────────────

  describe("secrets fallback chain", () => {
    test("Twilio: prefers secrets over config", () => {
      const tenant = {
        id: "uuid-tw",
        slug: "tw",
        config: {
          messaging: {
            twilio: { account_sid: "config-sid", auth_token: "config-token" },
          },
        },
        secrets: {
          twilio_account_sid: "secret-sid",
          twilio_auth_token: "secret-token",
        },
      };

      const services = factory.getServicesForTenant(tenant);
      expect(services.twilio.config.accountSid).toBe("secret-sid");
      expect(services.twilio.config.authToken).toBe("secret-token");
    });

    test("Twilio: falls back to config when secrets missing", () => {
      const tenant = {
        id: "uuid-tw2",
        slug: "tw2",
        config: {
          messaging: {
            twilio: {
              account_sid: "config-sid",
              auth_token: "config-token",
              from: "+1234",
            },
          },
        },
        secrets: {},
      };

      const services = factory.getServicesForTenant(tenant);
      expect(services.twilio.config.accountSid).toBe("config-sid");
      expect(services.twilio.config.from).toBe("+1234");
    });

    test("HubSpot: uses secrets api key", () => {
      const tenant = {
        id: "uuid-hs",
        slug: "hs",
        config: { crm: { hubspot_portal_id: "portal-from-config" } },
        secrets: { hubspot_api_key: "hs-secret-key" },
      };

      const services = factory.getServicesForTenant(tenant);
      expect(services.hubspot.config.apiKey).toBe("hs-secret-key");
      expect(services.hubspot.config.portalId).toBe("portal-from-config");
    });
  });
});
