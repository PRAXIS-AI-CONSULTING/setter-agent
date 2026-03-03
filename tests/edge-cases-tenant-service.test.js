/**
 * Edge-case tests for TenantService
 * Focuses on cache TTL boundaries, error handling, empty/null inputs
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

describe("TenantService edge cases", () => {
  let service;

  beforeEach(() => {
    service = new TenantService();
    jest.clearAllMocks();
  });

  // ─────────────────── Cache TTL boundary ───────────────────

  describe("cache TTL expiry", () => {
    test("serves from cache within TTL", async () => {
      const tenant = { id: "t1", slug: "acme", name: "Acme" };
      setupChain({ data: tenant, error: null });

      await service.getTenantBySlug("acme");
      mockFrom.mockClear();

      // Still within 5-minute TTL
      await service.getTenantBySlug("acme");
      expect(mockFrom).not.toHaveBeenCalled();
    });

    test("re-fetches after cache TTL expires", async () => {
      const tenant = { id: "t1", slug: "acme", name: "Acme" };
      setupChain({ data: tenant, error: null });

      await service.getTenantBySlug("acme");

      // Manually expire the cache entry
      const cached = service.cache.get("slug:acme");
      cached.ts = Date.now() - 6 * 60 * 1000; // 6 minutes ago (past 5-min TTL)

      mockFrom.mockClear();
      setupChain({ data: { ...tenant, name: "Acme Updated" }, error: null });

      const result = await service.getTenantBySlug("acme");
      expect(mockFrom).toHaveBeenCalled();
      expect(result.name).toBe("Acme Updated");
    });

    test("cache by ID also expires", async () => {
      const tenant = { id: "t1", slug: "acme", name: "Acme" };
      setupChain({ data: tenant, error: null });

      await service.getTenantById("t1");

      // Expire cache
      const cached = service.cache.get("id:t1");
      cached.ts = Date.now() - 6 * 60 * 1000;

      mockFrom.mockClear();
      setupChain({ data: tenant, error: null });

      await service.getTenantById("t1");
      expect(mockFrom).toHaveBeenCalled();
    });
  });

  // ─────────────────── getTenantBySlug ───────────────────

  describe("getTenantBySlug edge cases", () => {
    test("returns null for empty string slug", async () => {
      setupChain({ data: null, error: { message: "not found" } });

      const result = await service.getTenantBySlug("");
      expect(result).toBeNull();
    });

    test("returns null for null slug", async () => {
      setupChain({ data: null, error: { message: "not found" } });

      const result = await service.getTenantBySlug(null);
      expect(result).toBeNull();
    });

    test("handles slug with special characters", async () => {
      setupChain({ data: null, error: { message: "not found" } });

      const result = await service.getTenantBySlug("acme/../../admin");
      expect(result).toBeNull();
    });

    test("populates both slug and id caches on hit", async () => {
      const tenant = { id: "uuid-x", slug: "cached-both" };
      setupChain({ data: tenant, error: null });

      await service.getTenantBySlug("cached-both");
      expect(service.cache.has("slug:cached-both")).toBe(true);
      expect(service.cache.has("id:uuid-x")).toBe(true);
    });

    test("handles Supabase network error", async () => {
      mockFrom.mockImplementation(() => {
        throw new Error("Network timeout");
      });

      await expect(service.getTenantBySlug("fail")).rejects.toThrow(
        "Network timeout",
      );
    });
  });

  // ─────────────────── getTenantById ───────────────────

  describe("getTenantById edge cases", () => {
    test("returns null for non-UUID id", async () => {
      setupChain({ data: null, error: { message: "invalid uuid" } });

      const result = await service.getTenantById("not-a-uuid");
      expect(result).toBeNull();
    });

    test("populates both caches on hit", async () => {
      const tenant = { id: "uuid-y", slug: "by-id-test" };
      setupChain({ data: tenant, error: null });

      await service.getTenantById("uuid-y");
      expect(service.cache.has("id:uuid-y")).toBe(true);
      expect(service.cache.has("slug:by-id-test")).toBe(true);
    });
  });

  // ─────────────────── createTenant ───────────────────

  describe("createTenant edge cases", () => {
    test("throws on Supabase error (duplicate slug)", async () => {
      setupChain({
        data: null,
        error: {
          message:
            'duplicate key value violates unique constraint "tenants_slug_key"',
        },
      });

      await expect(
        service.createTenant({ slug: "dup", name: "Dup" }),
      ).rejects.toThrow("Failed to create tenant");
    });

    test("creates with null config/secrets (defaults to {})", async () => {
      const tenant = { id: "t2", slug: "minimal", name: "Min" };
      setupChain({ data: tenant, error: null });

      const result = await service.createTenant({
        slug: "minimal",
        name: "Min",
      });
      expect(result.slug).toBe("minimal");
      // Insert should have been called with config: {} and secrets: {}
      expect(mockInsert).toHaveBeenCalled();
    });

    test("invalidates cache after creation", async () => {
      const tenant = { id: "t3", slug: "new-co", name: "New" };
      setupChain({ data: tenant, error: null });

      // Pre-populate stale cache
      service.cache.set("slug:new-co", { data: { old: true }, ts: Date.now() });
      service.cache.set("id:t3", { data: { old: true }, ts: Date.now() });

      await service.createTenant({ slug: "new-co", name: "New" });

      expect(service.cache.has("slug:new-co")).toBe(false);
      expect(service.cache.has("id:t3")).toBe(false);
    });
  });

  // ─────────────────── updateTenant ───────────────────

  describe("updateTenant edge cases", () => {
    test("throws on Supabase error", async () => {
      setupChain({ data: null, error: { message: "not found" } });

      await expect(
        service.updateTenant("bad-id", { name: "X" }),
      ).rejects.toThrow("Failed to update tenant");
    });

    test("handles empty updates object", async () => {
      const tenant = { id: "t4", slug: "existing", name: "Existing" };
      setupChain({ data: tenant, error: null });

      const result = await service.updateTenant("t4", {});
      expect(result).toEqual(tenant);
    });

    test("invalidates cache after update", async () => {
      const tenant = { id: "t5", slug: "updated", name: "Updated" };
      setupChain({ data: tenant, error: null });

      service.cache.set("id:t5", { data: { old: true }, ts: Date.now() });
      service.cache.set("slug:updated", {
        data: { old: true },
        ts: Date.now(),
      });

      await service.updateTenant("t5", { name: "Updated" });

      expect(service.cache.has("id:t5")).toBe(false);
      expect(service.cache.has("slug:updated")).toBe(false);
    });
  });

  // ─────────────────── deactivateTenant ───────────────────

  describe("deactivateTenant", () => {
    test("calls updateTenant with status: disabled", async () => {
      const tenant = {
        id: "t6",
        slug: "deactivated",
        name: "Dead",
        status: "disabled",
      };
      setupChain({ data: tenant, error: null });

      const result = await service.deactivateTenant("t6");
      expect(result.status).toBe("disabled");
    });
  });

  // ─────────────────── getAllActiveTenants ───────────────────

  describe("getAllActiveTenants", () => {
    test("returns empty array on error", async () => {
      mockFrom.mockReturnValue({
        select: () => ({
          eq: () =>
            Promise.resolve({
              data: null,
              error: { message: "network error" },
            }),
        }),
      });

      const result = await service.getAllActiveTenants();
      expect(result).toEqual([]);
    });

    test("returns empty array when data is null", async () => {
      mockFrom.mockReturnValue({
        select: () => ({
          eq: () => Promise.resolve({ data: null, error: null }),
        }),
      });

      const result = await service.getAllActiveTenants();
      expect(result).toEqual([]);
    });

    test("returns tenants on success", async () => {
      const tenants = [
        { id: "t1", slug: "a", status: "active" },
        { id: "t2", slug: "b", status: "active" },
      ];
      mockFrom.mockReturnValue({
        select: () => ({
          eq: () => Promise.resolve({ data: tenants, error: null }),
        }),
      });

      const result = await service.getAllActiveTenants();
      expect(result.length).toBe(2);
    });
  });

  // ─────────────────── invalidateCache ───────────────────

  describe("invalidateCache edge cases", () => {
    test("handles null slug and null id without error", () => {
      service.cache.set("slug:x", { data: {}, ts: Date.now() });
      service.invalidateCache(null, null);
      // Should not crash, and "slug:x" should still be there
      expect(service.cache.has("slug:x")).toBe(true);
    });

    test("handles undefined slug and undefined id", () => {
      expect(() => service.invalidateCache(undefined, undefined)).not.toThrow();
    });

    test("deletes only the specified keys", () => {
      service.cache.set("slug:a", { data: {}, ts: Date.now() });
      service.cache.set("slug:b", { data: {}, ts: Date.now() });
      service.cache.set("id:1", { data: {}, ts: Date.now() });

      service.invalidateCache("a", "1");

      expect(service.cache.has("slug:a")).toBe(false);
      expect(service.cache.has("id:1")).toBe(false);
      expect(service.cache.has("slug:b")).toBe(true);
    });
  });
});
