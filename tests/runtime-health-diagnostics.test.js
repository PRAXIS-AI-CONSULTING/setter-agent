const request = require("supertest");

function loadRuntimeApp({
  redisPingImpl = async () => "PONG",
  supabaseHealthResult = { data: [{ id: "tenant-1" }], error: null },
  getAllActiveTenantsImpl = async () => [],
} = {}) {
  jest.resetModules();

  const mockRedis = {
    ping: jest.fn(redisPingImpl),
    quit: jest.fn(async () => {}),
  };

  const mockTenantService = {
    getTenantBySlug: jest.fn(async () => null),
    getTenantById: jest.fn(async () => null),
    getAllActiveTenants: jest.fn(getAllActiveTenantsImpl),
    createTenant: jest.fn(),
    updateTenant: jest.fn(),
    deactivateTenant: jest.fn(),
    clearCache: jest.fn(),
  };

  const mockServices = {
    qualificationEngine: {
      processMessage: jest.fn(async () => ({ text: "ok" })),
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
      upsertContact: jest.fn(async () => ({ success: true, contactId: "c-1" })),
      logEngagement: jest.fn(async () => {}),
      createDeal: jest.fn(async () => {}),
    },
    pipedrive: {
      findPerson: jest.fn(async () => null),
      createPerson: jest.fn(async () => ({ success: true, personId: "p-1" })),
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
    from: jest.fn((table) => {
      if (table === "tenants") {
        return {
          select: jest.fn(() => ({
            limit: jest.fn(async () => supabaseHealthResult),
            order: jest.fn(async () => ({ data: [], error: null })),
          })),
        };
      }

      return {
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            order: jest.fn(() => ({ limit: jest.fn(async () => ({ data: [], error: null })) })),
            maybeSingle: jest.fn(async () => ({ data: null, error: null })),
          })),
          order: jest.fn(async () => ({ data: [], error: null })),
          limit: jest.fn(async () => ({ data: [], error: null })),
        })),
      };
    }),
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
      app.listen = jest.fn((_port, callback) => {
        callback?.();
        return { close: jest.fn() };
      });
      return app;
    };
    Object.assign(mockExpress, actual);
    return mockExpress;
  });

  process.env.ADMIN_API_KEY = "test-admin-key";
  delete process.env.LEGACY_TENANT_SLUG;

  const app = require("../src/index");
  return { app, mocks: { mockRedis } };
}

afterEach(() => {
  jest.resetModules();
  jest.clearAllMocks();
  delete process.env.ADMIN_API_KEY;
  delete process.env.LEGACY_TENANT_SLUG;
});

describe("S01 runtime health and diagnostics contract", () => {
  test("GET /health reports dependency status truthfully when Supabase answers with an error payload", async () => {
    const { app } = loadRuntimeApp({
      supabaseHealthResult: {
        data: null,
        error: { message: "tenants table unavailable" },
      },
    });

    const response = await request(app).get("/health");

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({
      status: "degraded",
      dependencies: {
        redis: { status: "up" },
        supabase: {
          status: "down",
          reason: expect.stringContaining("tenants table unavailable"),
        },
      },
    });
  });

  test("GET /admin/runtime/diagnostics returns a redacted operator diagnostics surface behind the admin key", async () => {
    const { app } = loadRuntimeApp();
    process.env.OPENAI_API_KEY = "sk-live-secret";
    process.env.REDIS_URL = "redis://:super-secret@localhost:6379";

    const response = await request(app)
      .get("/admin/runtime/diagnostics")
      .set("x-admin-key", "test-admin-key");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      dependencies: expect.any(Object),
      workers: {
        bootstrap: expect.any(Object),
        reconcile: expect.any(Object),
      },
      ingress: {
        legacy_routes: {
          mode: expect.stringMatching(/disabled|migration-only/),
        },
      },
      last_error: null,
    });
    expect(JSON.stringify(response.body)).not.toContain("sk-live-secret");
    expect(JSON.stringify(response.body)).not.toContain("super-secret");
  });

  test("GET /health exposes a degraded failure signal when Redis connectivity breaks", async () => {
    const { app } = loadRuntimeApp({
      redisPingImpl: async () => {
        throw new Error("ECONNREFUSED redis");
      },
    });

    const response = await request(app).get("/health");

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({
      status: "degraded",
      dependencies: {
        redis: {
          status: "down",
          reason: expect.stringContaining("ECONNREFUSED"),
        },
      },
    });
  });

  test("runtime diagnostics preserve degraded dependency metadata after a failed health check", async () => {
    const { app } = loadRuntimeApp({
      redisPingImpl: async () => {
        throw new Error("ECONNREFUSED redis");
      },
    });

    await request(app).get("/health");

    const response = await request(app)
      .get("/admin/runtime/diagnostics")
      .set("x-admin-key", "test-admin-key");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      dependencies: {
        redis: {
          status: "down",
          reason: expect.stringContaining("ECONNREFUSED"),
        },
      },
      last_error: {
        scope: "dependency:redis",
        message: expect.stringContaining("ECONNREFUSED"),
      },
    });
  });

  test("worker bootstrap failures are reported as degraded runtime state instead of being mistaken for success", async () => {
    const { app } = loadRuntimeApp({
      getAllActiveTenantsImpl: jest.fn(async ({ throwOnError } = {}) => {
        if (throwOnError) {
          throw new Error("Failed to fetch active tenants: fetch failed");
        }
        return [];
      }),
    });

    const healthResponse = await request(app).get("/health");
    expect(healthResponse.status).toBe(503);
    expect(healthResponse.body).toMatchObject({
      status: "degraded",
      workers: {
        bootstrap: {
          status: "down",
        },
      },
    });

    const diagnosticsResponse = await request(app)
      .get("/admin/runtime/diagnostics")
      .set("x-admin-key", "test-admin-key");

    expect(diagnosticsResponse.status).toBe(200);
    expect(diagnosticsResponse.body).toMatchObject({
      status: "degraded",
      workers: {
        bootstrap: {
          status: "down",
          last_error: {
            message: expect.stringContaining("Failed to fetch active tenants"),
          },
        },
      },
      last_error: {
        scope: "workers:bootstrap",
        message: expect.stringContaining("Failed to fetch active tenants"),
      },
    });
  });
});
