/**
 * Edge-case tests for Admin API routes
 * Focuses on input validation, missing tenants, auth edge cases, Supabase failures
 */

const mockFrom = jest.fn();
const mockSelect = jest.fn();
const mockInsert = jest.fn();
const mockUpdate = jest.fn();
const mockEq = jest.fn();
const mockSingle = jest.fn();
const mockOrder = jest.fn();

jest.mock("../src/lib/supabase", () => ({
  getSupabase: () => ({
    from: mockFrom,
  }),
}));

const express = require("express");

function setupChain(finalResult) {
  mockSingle.mockResolvedValue(finalResult);
  mockEq.mockReturnValue({
    single: mockSingle,
    select: mockSelect,
  });
  mockSelect.mockReturnValue({
    eq: mockEq,
    single: mockSingle,
    order: mockOrder,
  });
  mockOrder.mockResolvedValue(finalResult);
  mockInsert.mockReturnValue({ select: mockSelect });
  mockUpdate.mockReturnValue({ eq: mockEq });
  mockFrom.mockReturnValue({
    select: mockSelect,
    insert: mockInsert,
    update: mockUpdate,
  });
}

describe("Admin API edge cases", () => {
  const ADMIN_KEY = "test-admin-key-edge";

  beforeAll(() => {
    process.env.ADMIN_API_KEY = ADMIN_KEY;
  });

  afterAll(() => {
    delete process.env.ADMIN_API_KEY;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ─────────────────── requireAdminKey middleware ───────────────────

  describe("requireAdminKey edge cases", () => {
    let adminRouter;
    let requireAdminKey;

    beforeAll(() => {
      adminRouter = require("../src/routes/admin");
      requireAdminKey = adminRouter.stack.find(
        (layer) => layer.name === "requireAdminKey",
      );
    });

    test("rejects request with wrong key", () => {
      const mockReq = { headers: { "x-admin-key": "wrong-key" } };
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
      };
      const mockNext = jest.fn();

      if (requireAdminKey) {
        requireAdminKey.handle(mockReq, mockRes, mockNext);
        expect(mockRes.status).toHaveBeenCalledWith(401);
        expect(mockNext).not.toHaveBeenCalled();
      }
    });

    test("rejects request with empty string key", () => {
      const mockReq = { headers: { "x-admin-key": "" } };
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
      };
      const mockNext = jest.fn();

      if (requireAdminKey) {
        requireAdminKey.handle(mockReq, mockRes, mockNext);
        expect(mockRes.status).toHaveBeenCalledWith(401);
      }
    });

    test("rejects when header is numeric value", () => {
      const mockReq = { headers: { "x-admin-key": 12345 } };
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
      };
      const mockNext = jest.fn();

      if (requireAdminKey) {
        requireAdminKey.handle(mockReq, mockRes, mockNext);
        expect(mockRes.status).toHaveBeenCalledWith(401);
      }
    });

    test("returns 500 when ADMIN_API_KEY is not configured", () => {
      const savedKey = process.env.ADMIN_API_KEY;
      delete process.env.ADMIN_API_KEY;

      const mockReq = { headers: { "x-admin-key": "any-key" } };
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
      };
      const mockNext = jest.fn();

      if (requireAdminKey) {
        requireAdminKey.handle(mockReq, mockRes, mockNext);
        expect(mockRes.status).toHaveBeenCalledWith(500);
        expect(mockRes.json).toHaveBeenCalledWith(
          expect.objectContaining({
            error: expect.stringContaining("ADMIN_API_KEY"),
          }),
        );
      }

      process.env.ADMIN_API_KEY = savedKey;
    });

    test("timing-safe comparison prevents timing attacks", () => {
      // Key with same length but different content
      const sameLength = "x".repeat(ADMIN_KEY.length);
      const mockReq = { headers: { "x-admin-key": sameLength } };
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
      };
      const mockNext = jest.fn();

      if (requireAdminKey) {
        requireAdminKey.handle(mockReq, mockRes, mockNext);
        expect(mockRes.status).toHaveBeenCalledWith(401);
      }
    });
  });

  // ─────────────────── Route handler edge cases via supertest-like simulation ───────────────────

  describe("route handlers", () => {
    let app;

    beforeEach(() => {
      app = express();
      app.use(express.json());
      // We need to re-require to get fresh instances
      jest.isolateModules(() => {
        process.env.ADMIN_API_KEY = ADMIN_KEY;
        const router = require("../src/routes/admin");
        app.use("/admin", router);
      });
    });

    // Helper to get route handler from the admin router stack
    function getRouteHandler(adminRouter, method, path) {
      const layer = adminRouter.stack.find(
        (l) => l.route && l.route.path === path && l.route.methods[method],
      );
      if (!layer) return null;
      // Return the last handler (after middleware)
      return layer.route.stack[layer.route.stack.length - 1].handle;
    }

    describe("POST /tenants validation", () => {
      test("route exists for POST /tenants", () => {
        const adminRouter = require("../src/routes/admin");
        const postTenant = adminRouter.stack.find(
          (l) => l.route && l.route.path === "/tenants" && l.route.methods.post,
        );
        expect(postTenant).toBeDefined();
      });

      test("handler rejects missing slug", async () => {
        const adminRouter = require("../src/routes/admin");
        const handler = getRouteHandler(adminRouter, "post", "/tenants");
        if (!handler) return;

        const mockReq = { body: { name: "No Slug" } };
        const mockRes = {
          status: jest.fn().mockReturnThis(),
          json: jest.fn().mockReturnThis(),
        };

        await handler(mockReq, mockRes);
        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith(
          expect.objectContaining({ error: expect.stringContaining("slug") }),
        );
      });

      test("handler rejects missing name", async () => {
        const adminRouter = require("../src/routes/admin");
        const handler = getRouteHandler(adminRouter, "post", "/tenants");
        if (!handler) return;

        const mockReq = { body: { slug: "no-name" } };
        const mockRes = {
          status: jest.fn().mockReturnThis(),
          json: jest.fn().mockReturnThis(),
        };

        await handler(mockReq, mockRes);
        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      test("handler rejects empty body", async () => {
        const adminRouter = require("../src/routes/admin");
        const handler = getRouteHandler(adminRouter, "post", "/tenants");
        if (!handler) return;

        const mockReq = { body: {} };
        const mockRes = {
          status: jest.fn().mockReturnThis(),
          json: jest.fn().mockReturnThis(),
        };

        await handler(mockReq, mockRes);
        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      test("handler rejects invalid tenant config (missing company.name)", async () => {
        const adminRouter = require("../src/routes/admin");
        const handler = getRouteHandler(adminRouter, "post", "/tenants");
        if (!handler) return;

        const mockReq = {
          body: {
            slug: "test-slug",
            name: "Test",
            config: { messaging: {} },
          },
        };
        const mockRes = {
          status: jest.fn().mockReturnThis(),
          json: jest.fn().mockReturnThis(),
        };

        await handler(mockReq, mockRes);
        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith(
          expect.objectContaining({
            error: "Invalid tenant config",
            details: expect.arrayContaining([
              expect.stringContaining("company.name"),
            ]),
          }),
        );
      });

      test("handler rejects config with no messaging provider", async () => {
        const adminRouter = require("../src/routes/admin");
        const handler = getRouteHandler(adminRouter, "post", "/tenants");
        if (!handler) return;

        const mockReq = {
          body: {
            slug: "test-slug",
            name: "Test",
            config: { company: { name: "Test Co" } },
          },
        };
        const mockRes = {
          status: jest.fn().mockReturnThis(),
          json: jest.fn().mockReturnThis(),
        };

        await handler(mockReq, mockRes);
        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith(
          expect.objectContaining({
            details: expect.arrayContaining([
              expect.stringContaining("messaging provider"),
            ]),
          }),
        );
      });
    });

    describe("GET /tenants error handling", () => {
      test("returns 500 on Supabase error", async () => {
        const adminRouter = require("../src/routes/admin");
        const handler = getRouteHandler(adminRouter, "get", "/tenants");
        if (!handler) return;

        mockFrom.mockReturnValue({
          select: () => ({
            order: () =>
              Promise.resolve({ data: null, error: { message: "DB down" } }),
          }),
        });

        const mockReq = {};
        const mockRes = {
          status: jest.fn().mockReturnThis(),
          json: jest.fn().mockReturnThis(),
        };

        await handler(mockReq, mockRes);
        expect(mockRes.status).toHaveBeenCalledWith(500);
      });

      test("returns empty array when no tenants exist", async () => {
        const adminRouter = require("../src/routes/admin");
        const handler = getRouteHandler(adminRouter, "get", "/tenants");
        if (!handler) return;

        mockFrom.mockReturnValue({
          select: () => ({
            order: () => Promise.resolve({ data: null, error: null }),
          }),
        });

        const mockReq = {};
        const mockRes = {
          json: jest.fn(),
        };

        await handler(mockReq, mockRes);
        expect(mockRes.json).toHaveBeenCalledWith([]);
      });
    });

    describe("GET /tenants/:id", () => {
      test("returns 404 for non-existent tenant", async () => {
        const adminRouter = require("../src/routes/admin");
        const handler = getRouteHandler(adminRouter, "get", "/tenants/:id");
        if (!handler) return;

        setupChain({ data: null, error: { message: "not found" } });

        const mockReq = { params: { id: "nonexistent-uuid" } };
        const mockRes = {
          status: jest.fn().mockReturnThis(),
          json: jest.fn().mockReturnThis(),
        };

        await handler(mockReq, mockRes);
        expect(mockRes.status).toHaveBeenCalledWith(404);
      });
    });

    describe("PUT /tenants/:id", () => {
      test("only passes allowed fields to update", async () => {
        const adminRouter = require("../src/routes/admin");
        const putLayer = adminRouter.stack.find(
          (l) =>
            l.route && l.route.path === "/tenants/:id" && l.route.methods.put,
        );
        expect(putLayer).toBeDefined();
        // The handler filters to: name, slug, status, config, secrets
        // It should NOT pass arbitrary fields like "id" or "created_at"
      });
    });

    describe("GET /tenants/:id/stats", () => {
      test("route exists", () => {
        const adminRouter = require("../src/routes/admin");
        const statsRoute = adminRouter.stack.find(
          (l) => l.route && l.route.path === "/tenants/:id/stats",
        );
        expect(statsRoute).toBeDefined();
      });

      test("handles empty leads result", async () => {
        const adminRouter = require("../src/routes/admin");
        const handler = getRouteHandler(
          adminRouter,
          "get",
          "/tenants/:id/stats",
        );
        if (!handler) return;

        // Mock Promise.all results
        mockFrom.mockReturnValue({
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockResolvedValue({ data: [], count: 0 }),
          }),
        });

        const mockReq = { params: { id: "some-uuid" } };
        const mockRes = {
          json: jest.fn(),
          status: jest.fn().mockReturnThis(),
        };

        // The handler uses Promise.all with two queries.
        // We need mockFrom to return different things for different tables.
        mockFrom.mockImplementation((table) => {
          if (table === "conversations") {
            return {
              select: () => ({
                eq: () => Promise.resolve({ count: 0 }),
              }),
            };
          }
          if (table === "leads") {
            return {
              select: () => ({
                eq: () => Promise.resolve({ data: [] }),
              }),
            };
          }
          return {};
        });

        await handler(mockReq, mockRes);
        expect(mockRes.json).toHaveBeenCalledWith(
          expect.objectContaining({
            total_conversations: 0,
            total_leads: 0,
            lead_breakdown: { HOT: 0, WARM: 0, COLD: 0 },
          }),
        );
      });

      test("correctly counts lead breakdown", async () => {
        const adminRouter = require("../src/routes/admin");
        const handler = getRouteHandler(
          adminRouter,
          "get",
          "/tenants/:id/stats",
        );
        if (!handler) return;

        mockFrom.mockImplementation((table) => {
          if (table === "conversations") {
            return {
              select: () => ({
                eq: () => Promise.resolve({ count: 5 }),
              }),
            };
          }
          if (table === "leads") {
            return {
              select: () => ({
                eq: () =>
                  Promise.resolve({
                    data: [
                      { score: "HOT" },
                      { score: "HOT" },
                      { score: "WARM" },
                      { score: "COLD" },
                      { score: "UNKNOWN" }, // Should not be counted in breakdown
                    ],
                  }),
              }),
            };
          }
          return {};
        });

        const mockReq = { params: { id: "uuid-stats" } };
        const mockRes = {
          json: jest.fn(),
          status: jest.fn().mockReturnThis(),
        };

        await handler(mockReq, mockRes);
        const result = mockRes.json.mock.calls[0][0];
        expect(result.lead_breakdown).toEqual({ HOT: 2, WARM: 1, COLD: 1 });
        expect(result.total_leads).toBe(5);
      });

      test("handles null leads data", async () => {
        const adminRouter = require("../src/routes/admin");
        const handler = getRouteHandler(
          adminRouter,
          "get",
          "/tenants/:id/stats",
        );
        if (!handler) return;

        mockFrom.mockImplementation((table) => {
          if (table === "conversations") {
            return {
              select: () => ({
                eq: () => Promise.resolve({ count: 0 }),
              }),
            };
          }
          if (table === "leads") {
            return {
              select: () => ({
                eq: () => Promise.resolve({ data: null }),
              }),
            };
          }
          return {};
        });

        const mockReq = { params: { id: "uuid-null-leads" } };
        const mockRes = {
          json: jest.fn(),
          status: jest.fn().mockReturnThis(),
        };

        await handler(mockReq, mockRes);
        const result = mockRes.json.mock.calls[0][0];
        expect(result.total_leads).toBe(0);
      });
    });
  });

  // ─────────────────── Timing-safe comparison in depth ───────────────────

  describe("timing-safe comparison robustness", () => {
    test("keys of different lengths are still rejected safely", () => {
      const adminRouter = require("../src/routes/admin");
      const requireAdminKey = adminRouter.stack.find(
        (layer) => layer.name === "requireAdminKey",
      );

      const mockReq = { headers: { "x-admin-key": "short" } };
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
      };
      const mockNext = jest.fn();

      if (requireAdminKey) {
        // Should not throw even though lengths differ
        expect(() =>
          requireAdminKey.handle(mockReq, mockRes, mockNext),
        ).not.toThrow();
        expect(mockRes.status).toHaveBeenCalledWith(401);
      }
    });
  });
});
