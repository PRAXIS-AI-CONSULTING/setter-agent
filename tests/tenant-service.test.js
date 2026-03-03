/**
 * Tests for TenantService
 */

const mockFrom = jest.fn();
const mockSelect = jest.fn();
const mockInsert = jest.fn();
const mockUpdate = jest.fn();
const mockEq = jest.fn();
const mockSingle = jest.fn();

jest.mock("../src/lib/supabase", () => ({
  getSupabase: () => ({
    from: mockFrom,
  }),
}));

const TenantService = require("../src/services/tenant-service");

function setupChain(finalResult) {
  mockSingle.mockResolvedValue(finalResult);
  mockEq.mockReturnValue({ single: mockSingle, select: mockSelect });
  mockSelect.mockReturnValue({ eq: mockEq, single: mockSingle });
  mockInsert.mockReturnValue({ select: mockSelect });
  mockUpdate.mockReturnValue({ eq: mockEq });
  mockFrom.mockReturnValue({
    select: mockSelect,
    insert: mockInsert,
    update: mockUpdate,
  });
}

describe("TenantService", () => {
  let service;

  beforeEach(() => {
    service = new TenantService();
    jest.clearAllMocks();
  });

  describe("getTenantBySlug", () => {
    test("returns tenant from Supabase", async () => {
      const tenant = { id: "uuid-1", slug: "acme", name: "Acme", config: {} };
      setupChain({ data: tenant, error: null });

      const result = await service.getTenantBySlug("acme");

      expect(result).toEqual(tenant);
      expect(mockFrom).toHaveBeenCalledWith("tenants");
    });

    test("returns cached tenant on second call", async () => {
      const tenant = { id: "uuid-1", slug: "acme", name: "Acme", config: {} };
      setupChain({ data: tenant, error: null });

      await service.getTenantBySlug("acme");
      mockFrom.mockClear();
      const result = await service.getTenantBySlug("acme");

      expect(result).toEqual(tenant);
      expect(mockFrom).not.toHaveBeenCalled();
    });

    test("returns null for missing tenant", async () => {
      setupChain({ data: null, error: { message: "not found" } });

      const result = await service.getTenantBySlug("nonexistent");
      expect(result).toBeNull();
    });
  });

  describe("getTenantById", () => {
    test("returns tenant by UUID", async () => {
      const tenant = { id: "uuid-2", slug: "beta", name: "Beta", config: {} };
      setupChain({ data: tenant, error: null });

      const result = await service.getTenantById("uuid-2");
      expect(result).toEqual(tenant);
    });
  });

  describe("createTenant", () => {
    test("creates a tenant with slug and name", async () => {
      const tenant = {
        id: "uuid-3",
        slug: "new-co",
        name: "New Co",
        config: { company: { name: "New Co" } },
        secrets: {},
      };
      setupChain({ data: tenant, error: null });

      const result = await service.createTenant({
        slug: "new-co",
        name: "New Co",
        config: { company: { name: "New Co" } },
      });

      expect(result.slug).toBe("new-co");
      expect(mockInsert).toHaveBeenCalled();
    });

    test("throws on Supabase error", async () => {
      setupChain({ data: null, error: { message: "duplicate slug" } });

      await expect(
        service.createTenant({ slug: "dup", name: "Dup" }),
      ).rejects.toThrow("Failed to create tenant");
    });
  });

  describe("updateTenant", () => {
    test("updates and invalidates cache", async () => {
      const tenant = {
        id: "uuid-4",
        slug: "updated",
        name: "Updated Co",
        config: {},
      };
      setupChain({ data: tenant, error: null });

      // Pre-populate cache
      service.cache.set("id:uuid-4", {
        data: { id: "uuid-4", slug: "old" },
        ts: Date.now(),
      });

      const result = await service.updateTenant("uuid-4", {
        name: "Updated Co",
      });
      expect(result.name).toBe("Updated Co");
      // Cache should be invalidated
      expect(service.cache.has("id:uuid-4")).toBe(false);
    });
  });

  describe("clearCache", () => {
    test("empties the cache", () => {
      service.cache.set("slug:test", { data: {}, ts: Date.now() });
      service.clearCache();
      expect(service.cache.size).toBe(0);
    });
  });
});
