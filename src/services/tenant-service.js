/**
 * Tenant Service
 * CRUD operations for tenant registry stored in Supabase
 * Includes in-memory cache with TTL to avoid DB hits on every webhook
 */

const { getSupabase } = require("../lib/supabase");

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const ACTIVE_STATUS_REVALIDATE_MS = 5 * 1000; // 5 seconds

class TenantService {
  constructor() {
    this.cache = new Map();
    this.statusRevalidations = new Map();
  }

  /**
   * Get a tenant by its URL slug (e.g. "acme-dental")
   * Uses in-memory cache with TTL
   */
  async getTenantBySlug(slug) {
    const cached = this.cache.get(`slug:${slug}`);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      return this.revalidateActiveTenant(cached);
    }

    const { data, error } = await getSupabase()
      .from("tenants")
      .select("*")
      .eq("slug", slug)
      .single();

    if (error || !data) return null;

    this.setCacheEntry(data);
    return data;
  }

  /**
   * Get a tenant by UUID
   */
  async getTenantById(id) {
    const cached = this.cache.get(`id:${id}`);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      return this.revalidateActiveTenant(cached);
    }

    const { data, error } = await getSupabase()
      .from("tenants")
      .select("*")
      .eq("id", id)
      .single();

    if (error || !data) return null;

    this.setCacheEntry(data);
    return data;
  }

  /**
   * Get all tenants with status 'active'
   */
  async getAllActiveTenants(options = {}) {
    const { throwOnError = false } = options;
    const { data, error } = await getSupabase()
      .from("tenants")
      .select("*")
      .eq("status", "active");

    if (error) {
      const fetchError = new Error(
        `Failed to fetch active tenants: ${error.message}`,
      );
      if (throwOnError) {
        throw fetchError;
      }

      console.error("[TenantService]", fetchError.message);
      return [];
    }

    return data || [];
  }

  /**
   * Create a new tenant
   */
  async createTenant({ slug, name, config, secrets }) {
    const { data, error } = await getSupabase()
      .from("tenants")
      .insert({ slug, name, config: config || {}, secrets: secrets || {} })
      .select()
      .single();

    if (error) {
      throw new Error(`Failed to create tenant: ${error.message}`);
    }

    this.invalidateCache(data.slug, data.id);
    return data;
  }

  /**
   * Update tenant config/secrets/status
   */
  async updateTenant(id, updates) {
    let previousSlug = this.cache.get(`id:${id}`)?.data?.slug;
    if (!previousSlug) {
      try {
        const { data: existing } = await getSupabase()
          .from("tenants")
          .select("slug")
          .eq("id", id)
          .single();
        previousSlug = existing?.slug;
      } catch (error) {
        previousSlug = null;
      }
    }

    const { data, error } = await getSupabase()
      .from("tenants")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      throw new Error(`Failed to update tenant: ${error.message}`);
    }

    this.invalidateCache(previousSlug, data.id);
    this.invalidateCache(data.slug, data.id);
    return data;
  }

  /**
   * Soft-delete: set status to 'disabled'
   */
  async deactivateTenant(id) {
    return this.updateTenant(id, { status: "disabled" });
  }

  /**
   * Clear cached entries for a tenant so next lookup hits DB
   */
  invalidateCache(slug, id) {
    if (slug) this.cache.delete(`slug:${slug}`);
    if (id) this.cache.delete(`id:${id}`);
  }

  /**
   * Clear entire cache (useful for tests)
   */
  clearCache() {
    this.cache.clear();
  }

  /**
   * Store cache entries for both slug and id keys
   */
  setCacheEntry(tenant) {
    const now = Date.now();
    const entry = {
      data: tenant,
      ts: now,
      statusCheckTs: now,
    };
    this.cache.set(`slug:${tenant.slug}`, entry);
    this.cache.set(`id:${tenant.id}`, entry);
  }

  /**
   * Revalidate tenant status on cache hits to keep state changes fresh.
   */
  async revalidateActiveTenant(cachedEntry) {
    if (!cachedEntry?.data) return null;

    const revalidationKey = `id:${cachedEntry.data.id}`;
    const inFlightRevalidation = this.statusRevalidations.get(revalidationKey);
    if (inFlightRevalidation) {
      return inFlightRevalidation;
    }

    const lastStatusCheck = cachedEntry.statusCheckTs || cachedEntry.ts;
    if (Date.now() - lastStatusCheck < ACTIVE_STATUS_REVALIDATE_MS) {
      const latestEntry = this.cache.get(revalidationKey);
      if (latestEntry?.data && (latestEntry.ts || 0) > (cachedEntry.ts || 0)) {
        return latestEntry.data;
      }
      return cachedEntry.data;
    }

    const revalidationPromise = (async () => {
      const { data, error } = await getSupabase()
        .from("tenants")
        .select("*")
        .eq("id", cachedEntry.data.id)
        .single();

      if (error || !data) {
        this.invalidateCache(cachedEntry.data.slug, cachedEntry.data.id);
        return null;
      }

      this.setCacheEntry(data);
      return data;
    })();

    this.statusRevalidations.set(revalidationKey, revalidationPromise);
    try {
      return await revalidationPromise;
    } finally {
      this.statusRevalidations.delete(revalidationKey);
    }
  }
}

module.exports = TenantService;
