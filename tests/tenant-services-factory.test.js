/**
 * Tests for TenantServicesFactory
 */

jest.mock("../src/workflows/qualification-engine", () => {
  return jest.fn().mockImplementation((config) => ({
    config,
    conversationManager: { tenantId: config.tenantId },
    processMessage: jest.fn(),
    close: jest.fn(),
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
    stopDailySummaryScheduler: jest.fn(),
    stopWeeklySummaryScheduler: jest.fn(),
  }));
});

const TenantServicesFactory = require("../src/services/tenant-services-factory");

describe("TenantServicesFactory", () => {
  let factory;

  const tenantA = {
    id: "uuid-a",
    slug: "acme",
    config: {
      company: { industry: "dental", name: "Acme Dental" },
      crm: { provider: "hubspot" },
      calendar: { provider: "calendly" },
      messaging: { whatsapp_provider: "360dialog" },
    },
    secrets: {
      whatsapp_api_key: "wa-key-a",
      whatsapp_phone_number_id: "phone-a",
      hubspot_api_key: "hs-key-a",
    },
  };

  const tenantB = {
    id: "uuid-b",
    slug: "beta",
    config: {
      company: { industry: "real_estate", name: "Beta Realty" },
      crm: {
        provider: "pipedrive",
        pipedrive: { domain: "beta.pipedrive.com" },
      },
      calendar: { provider: "calcom" },
      messaging: {},
    },
    secrets: {
      whatsapp_api_key: "wa-key-b",
      pipedrive_api_key: "pd-key-b",
    },
  };

  beforeEach(() => {
    factory = new TenantServicesFactory();
  });

  test("creates isolated services for different tenants", () => {
    const servA = factory.getServicesForTenant(tenantA);
    const servB = factory.getServicesForTenant(tenantB);

    expect(servA.crmProvider).toBe("hubspot");
    expect(servB.crmProvider).toBe("pipedrive");
    expect(servA.calendarProvider).toBe("calendly");
    expect(servB.calendarProvider).toBe("calcom");
  });

  test("returns cached services on second call for same tenant", () => {
    const first = factory.getServicesForTenant(tenantA);
    const second = factory.getServicesForTenant(tenantA);

    expect(first).toBe(second); // same reference
  });

  test("creates fresh services after cache invalidation", () => {
    const first = factory.getServicesForTenant(tenantA);
    factory.invalidate(tenantA.id);
    const second = factory.getServicesForTenant(tenantA);

    expect(first).not.toBe(second);
  });

  test("passes tenant ID to qualification engine", () => {
    const services = factory.getServicesForTenant(tenantA);
    expect(services.qualificationEngine.config.tenantId).toBe("uuid-a");
  });

  test("passes correct API keys to WhatsApp client", () => {
    const services = factory.getServicesForTenant(tenantA);
    expect(services.whatsapp.config.apiKey).toBe("wa-key-a");
  });

  test("passes correct API keys to CRM clients", () => {
    const services = factory.getServicesForTenant(tenantA);
    expect(services.hubspot.config.apiKey).toBe("hs-key-a");

    const servB = factory.getServicesForTenant(tenantB);
    expect(servB.pipedrive.config.apiKey).toBe("pd-key-b");
  });

  test("clearCache empties all cached services", () => {
    factory.getServicesForTenant(tenantA);
    factory.getServicesForTenant(tenantB);
    expect(factory.cache.size).toBe(2);

    factory.clearCache();
    expect(factory.cache.size).toBe(0);
  });
});
