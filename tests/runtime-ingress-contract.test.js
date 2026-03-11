const request = require("supertest");

function loadRuntimeApp({ legacyTenantSlug } = {}) {
  jest.resetModules();

  const tenant = {
    id: "tenant-1",
    slug: "acme-dental",
    status: "active",
    config: {},
    secrets: {
      form_webhook_secret: "tenant-form-secret",
    },
  };

  const mockRedis = {
    ping: jest.fn(async () => "PONG"),
    quit: jest.fn(async () => {}),
  };

  const mockTenantService = {
    getTenantBySlug: jest.fn(async (slug) =>
      slug === tenant.slug ? tenant : null,
    ),
    getTenantById: jest.fn(async () => tenant),
    getAllActiveTenants: jest.fn(async () => []),
    createTenant: jest.fn(),
    updateTenant: jest.fn(),
    deactivateTenant: jest.fn(),
    clearCache: jest.fn(),
  };

  const mockServices = {
    qualificationEngine: {
      processMessage: jest.fn(async () => ({ text: "Thanks, we'll text you shortly." })),
      getConversation: jest.fn(async () => null),
      getSummary: jest.fn(async () => "summary"),
      getMetrics: jest.fn(async () => null),
      conversationManager: { updateState: jest.fn(async () => {}) },
    },
    whatsapp: {
      sendText: jest.fn(async () => {}),
      markAsRead: jest.fn(async () => {}),
    },
    twilio: { sendSMS: jest.fn(async () => {}), isConfigured: false },
    hubspot: {
      upsertContact: jest.fn(async () => ({ success: true, contactId: "contact-1" })),
      logEngagement: jest.fn(async () => {}),
      createDeal: jest.fn(async () => {}),
    },
    pipedrive: {
      findPerson: jest.fn(async () => null),
      createPerson: jest.fn(async () => ({ success: true, personId: "person-1" })),
      updatePerson: jest.fn(async () => ({ success: true })),
      addNote: jest.fn(async () => {}),
      createDeal: jest.fn(async () => {}),
    },
    alerts: {
      sendHotLeadAlert: jest.fn(async () => {}),
      sendBookingAlert: jest.fn(async () => {}),
    },
    reminderEngine: {
      startPolling: jest.fn(),
      stopPolling: jest.fn(),
      scheduleReminders: jest.fn(async () => {}),
      cancelReminders: jest.fn(async () => {}),
      getPendingCount: jest.fn(async () => 0),
    },
    nurtureEngine: { startPolling: jest.fn(), stopPolling: jest.fn() },
    noshowHandler: {
      startPolling: jest.fn(),
      stopPolling: jest.fn(),
      markCompleted: jest.fn(async () => {}),
    },
    crmProvider: "hubspot",
    calendarProvider: "calendly",
  };

  const mockTenantServicesFactory = {
    getServicesForTenant: jest.fn(() => mockServices),
    clearCache: jest.fn(),
    invalidate: jest.fn(),
  };

  const mockSupabase = {
    from: jest.fn(() => ({
      select: jest.fn(() => ({
        limit: jest.fn(async () => ({ data: [{ id: tenant.id }], error: null })),
        order: jest.fn(async () => ({ data: [], error: null })),
      })),
      insert: jest.fn(() => ({
        select: jest.fn(() => ({
          single: jest.fn(async () => ({ data: { id: "appointment-1" }, error: null })),
        })),
      })),
      update: jest.fn(() => ({ eq: jest.fn(async () => ({ data: null, error: null })) })),
      eq: jest.fn(() => ({
        eq: jest.fn(() => ({
          order: jest.fn(() => ({ limit: jest.fn(async () => ({ data: null, error: null })) })),
          maybeSingle: jest.fn(async () => ({ data: null, error: null })),
        })),
        order: jest.fn(() => ({ limit: jest.fn(async () => ({ data: [], error: null })) })),
      })),
    })),
  };

  jest.doMock("ioredis", () => jest.fn(() => mockRedis));
  jest.doMock("../src/lib/supabase", () => ({
    getSupabase: () => mockSupabase,
  }));
  jest.doMock("../src/services/tenant-service", () =>
    jest.fn(() => mockTenantService),
  );
  jest.doMock("../src/services/tenant-services-factory", () =>
    jest.fn(() => mockTenantServicesFactory),
  );
  jest.doMock("express-rate-limit", () =>
    jest.fn(() => {
      const middleware = (_req, _res, next) => next();
      middleware.resetKey = jest.fn();
      return middleware;
    }),
  );
  jest.doMock("express", () => {
    const actual = jest.requireActual("express");
    const mockExpress = (...args) => {
      const app = actual(...args);
      app.listen = jest.fn(() => ({ close: jest.fn() }));
      return app;
    };
    Object.assign(mockExpress, actual);
    return mockExpress;
  });

  process.env.ADMIN_API_KEY = "test-admin-key";
  if (legacyTenantSlug) process.env.LEGACY_TENANT_SLUG = legacyTenantSlug;
  else delete process.env.LEGACY_TENANT_SLUG;

  const app = require("../src/index");

  return {
    app,
    mocks: {
      tenant,
      mockTenantService,
      mockServices,
    },
  };
}

function buildFormPayload() {
  return {
    name: "Jamie Prospect",
    first_name: "Jamie",
    last_name: "Prospect",
    email: "jamie@example.com",
    phone: "+56912345678",
    form_id: "lp-001",
    submitted_at: "2026-03-11T22:00:00.000Z",
    utm_source: "google",
    utm_campaign: "brand",
  };
}

afterEach(() => {
  jest.resetModules();
  jest.clearAllMocks();
  delete process.env.ADMIN_API_KEY;
  delete process.env.LEGACY_TENANT_SLUG;
});

describe("S01 tenant-scoped ingress contract", () => {
  test("sanctioned form ingress is tenant-scoped at POST /webhook/:tenantSlug/form", async () => {
    const { app, mocks } = loadRuntimeApp();

    const response = await request(app)
      .post(`/webhook/${mocks.tenant.slug}/form`)
      .set("x-webhook-secret", mocks.tenant.secrets.form_webhook_secret)
      .send(buildFormPayload());

    expect(response.status).toBe(200);
    expect(response.headers["x-tenant-slug"]).toBe(mocks.tenant.slug);
    expect(response.headers["x-legacy-route-mode"]).toBeUndefined();
    expect(mocks.mockTenantService.getTenantBySlug).toHaveBeenCalledWith(
      mocks.tenant.slug,
    );
    expect(mocks.mockServices.qualificationEngine.processMessage).toHaveBeenCalledWith(
      "+56912345678",
      "Hola",
      expect.objectContaining({
        source: "landing_page",
        email: "jamie@example.com",
      }),
    );
  });

  test("legacy unscoped ingress stays disabled unless a migration tenant is explicitly configured", async () => {
    const { app } = loadRuntimeApp();

    const response = await request(app)
      .post("/webhook/form")
      .set("x-webhook-secret", "tenant-form-secret")
      .send(buildFormPayload());

    expect(response.status).toBe(404);
  });

  test("legacy aliases declare migration-only mode when LEGACY_TENANT_SLUG is enabled", async () => {
    const { app } = loadRuntimeApp({ legacyTenantSlug: "acme-dental" });

    const response = await request(app)
      .post("/webhook/form")
      .set("x-webhook-secret", "tenant-form-secret")
      .send(buildFormPayload());

    expect(response.status).toBe(200);
    expect(response.headers["x-legacy-route-mode"]).toBe("migration-only");
    expect(response.headers["x-tenant-slug"]).toBe("acme-dental");
  });
});
