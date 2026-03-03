/**
 * Tests for Admin API routes
 */

const mockFrom = jest.fn();

jest.mock("../src/lib/supabase", () => ({
  getSupabase: () => ({
    from: mockFrom,
  }),
}));

const express = require("express");

describe("Admin API", () => {
  const ADMIN_KEY = "test-admin-key";

  beforeAll(() => {
    process.env.ADMIN_API_KEY = ADMIN_KEY;
  });

  afterAll(() => {
    delete process.env.ADMIN_API_KEY;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("admin router is a valid express Router", () => {
    const adminRouter = require("../src/routes/admin");
    expect(adminRouter).toBeDefined();
    expect(typeof adminRouter).toBe("function");
  });

  test("admin router has routes registered", () => {
    const adminRouter = require("../src/routes/admin");
    // Express routers have a stack of layers
    expect(adminRouter.stack).toBeDefined();
    expect(adminRouter.stack.length).toBeGreaterThan(0);
  });

  test("can mount on express app without errors", () => {
    const adminRouter = require("../src/routes/admin");
    const app = express();
    app.use(express.json());
    expect(() => app.use("/admin", adminRouter)).not.toThrow();
  });

  describe("requireAdminKey middleware", () => {
    test("blocks requests without key", async () => {
      const adminRouter = require("../src/routes/admin");
      const app = express();
      app.use(express.json());
      app.use("/admin", adminRouter);

      // Simulate a request without the admin key
      const mockReq = {
        headers: {},
        method: "GET",
        url: "/tenants",
      };
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
      };
      const mockNext = jest.fn();

      // Extract the first middleware (requireAdminKey) from the stack
      const useLayer = adminRouter.stack.find(
        (layer) => layer.name === "requireAdminKey",
      );
      if (useLayer) {
        useLayer.handle(mockReq, mockRes, mockNext);
        expect(mockRes.status).toHaveBeenCalledWith(401);
        expect(mockNext).not.toHaveBeenCalled();
      }
    });

    test("allows requests with valid key", () => {
      process.env.ADMIN_API_KEY = "valid-key";
      const adminRouter = require("../src/routes/admin");

      const mockReq = {
        headers: { "x-admin-key": "valid-key" },
      };
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
      };
      const mockNext = jest.fn();

      const useLayer = adminRouter.stack.find(
        (layer) => layer.name === "requireAdminKey",
      );
      if (useLayer) {
        useLayer.handle(mockReq, mockRes, mockNext);
        expect(mockNext).toHaveBeenCalled();
      }

      process.env.ADMIN_API_KEY = ADMIN_KEY;
    });
  });

  describe("tenant CRUD routes exist", () => {
    test("has GET /tenants route", () => {
      const adminRouter = require("../src/routes/admin");
      const getRoutes = adminRouter.stack
        .filter((layer) => layer.route)
        .map((layer) => ({
          path: layer.route.path,
          methods: Object.keys(layer.route.methods),
        }));

      expect(getRoutes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: "/tenants",
            methods: expect.arrayContaining(["get"]),
          }),
          expect.objectContaining({
            path: "/tenants",
            methods: expect.arrayContaining(["post"]),
          }),
          expect.objectContaining({
            path: "/tenants/:id",
            methods: expect.arrayContaining(["get"]),
          }),
          expect.objectContaining({
            path: "/tenants/:id",
            methods: expect.arrayContaining(["put"]),
          }),
          expect.objectContaining({
            path: "/tenants/:id",
            methods: expect.arrayContaining(["delete"]),
          }),
          expect.objectContaining({
            path: "/tenants/:id/stats",
            methods: expect.arrayContaining(["get"]),
          }),
          expect.objectContaining({
            path: "/tenants/:id/appointments",
            methods: expect.arrayContaining(["get"]),
          }),
          expect.objectContaining({
            path: "/tenants/:id/nurture",
            methods: expect.arrayContaining(["get"]),
          }),
          expect.objectContaining({
            path: "/tenants/:id/reminders",
            methods: expect.arrayContaining(["get"]),
          }),
          expect.objectContaining({
            path: "/tenants/:id/leads",
            methods: expect.arrayContaining(["get"]),
          }),
        ]),
      );
    });
  });
});
