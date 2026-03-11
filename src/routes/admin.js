/**
 * Admin API Routes
 * CRUD endpoints for tenant management and setter metrics.
 */

const crypto = require("crypto");
const express = require("express");
const rateLimit = require("express-rate-limit");
const TenantService = require("../services/tenant-service");
const TenantServicesFactory = require("../services/tenant-services-factory");
const runtimeStatus = require("../services/runtime-status");
const { getSupabase } = require("../lib/supabase");

let tenantService = new TenantService();
let tenantServicesFactory = new TenantServicesFactory();

const router = express.Router();

function validateTenantConfig(config) {
  const errors = [];
  if (!config) return errors;

  if (!config.company?.name) {
    errors.push("company.name is required");
  }

  const hasWhatsApp = config.messaging?.whatsapp_provider || config.messaging?.default_country_code;
  const hasTwilio = config.messaging?.twilio?.from;
  if (!hasWhatsApp && !hasTwilio) {
    errors.push("At least one messaging provider (whatsapp or twilio) must be configured");
  }

  return errors;
}

const adminRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function requireAdminKey(req, res, next) {
  const adminKey = process.env.ADMIN_API_KEY;
  if (!adminKey) {
    return res.status(500).json({ error: "ADMIN_API_KEY not configured" });
  }

  const provided = req.headers["x-admin-key"];
  if (!provided || !timingSafeEqual(provided, adminKey)) {
    return res.status(401).json({ error: "Invalid or missing admin key" });
  }

  next();
}

router.use(adminRateLimiter);
router.use(requireAdminKey);

function sendRuntimeDiagnostics(_req, res) {
  res.json(runtimeStatus.getDiagnosticsSnapshot());
}

router.get("/runtime", sendRuntimeDiagnostics);
router.get("/runtime/diagnostics", sendRuntimeDiagnostics);

router.get("/tenants", async (_req, res) => {
  try {
    const { data, error } = await getSupabase()
      .from("tenants")
      .select("id, slug, name, status, created_at, updated_at")
      .order("created_at", { ascending: false });

    if (error) throw error;
    res.json(data || []);
  } catch (error) {
    console.error("[Admin] List tenants failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

router.get("/tenants/:id", async (req, res) => {
  try {
    const tenant = await tenantService.getTenantById(req.params.id);
    if (!tenant) return res.status(404).json({ error: "Tenant not found" });
    res.json(tenant);
  } catch (error) {
    console.error("[Admin] Get tenant failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

router.post("/tenants", async (req, res) => {
  try {
    const { slug, name, config, secrets } = req.body;
    if (!slug || !name) {
      return res.status(400).json({ error: "slug and name are required" });
    }

    if (config) {
      const configErrors = validateTenantConfig(config);
      if (configErrors.length > 0) {
        return res.status(400).json({ error: "Invalid tenant config", details: configErrors });
      }
    }

    const tenant = await tenantService.createTenant({
      slug,
      name,
      config,
      secrets,
    });
    res.status(201).json(tenant);
  } catch (error) {
    console.error("[Admin] Create tenant failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

router.put("/tenants/:id", async (req, res) => {
  try {
    const existing = await tenantService.getTenantById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Tenant not found" });

    const updates = {};
    for (const key of ["name", "slug", "status", "config", "secrets"]) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    if (updates.config) {
      const configErrors = validateTenantConfig(updates.config);
      if (configErrors.length > 0) {
        return res.status(400).json({ error: "Invalid tenant config", details: configErrors });
      }
    }

    const tenant = await tenantService.updateTenant(req.params.id, updates);

    if (
      updates.config !== undefined ||
      updates.secrets !== undefined ||
      updates.status !== undefined
    ) {
      tenantServicesFactory.invalidate(req.params.id);
    }

    res.json(tenant);
  } catch (error) {
    console.error("[Admin] Update tenant failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

router.delete("/tenants/:id", async (req, res) => {
  try {
    const existing = await tenantService.getTenantById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Tenant not found" });

    const tenant = await tenantService.deactivateTenant(req.params.id);
    tenantServicesFactory.invalidate(req.params.id);
    res.json({ message: "Tenant deactivated", tenant });
  } catch (error) {
    console.error("[Admin] Deactivate tenant failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

router.get("/tenants/:id/stats", async (req, res) => {
  try {
    const supabase = getSupabase();
    const tenantId = req.params.id;

    const [conversationsResult, leadsResult] = await Promise.all([
      supabase
        .from("conversations")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", tenantId),
      supabase.from("leads").select("score").eq("tenant_id", tenantId),
    ]);

    const leads = leadsResult.data || [];
    const breakdown = { HOT: 0, WARM: 0, COLD: 0 };
    for (const lead of leads) {
      if (breakdown[lead.score] !== undefined) breakdown[lead.score] += 1;
    }

    res.json({
      tenant_id: tenantId,
      total_conversations: conversationsResult.count || 0,
      total_leads: leads.length,
      lead_breakdown: breakdown,
    });
  } catch (error) {
    console.error("[Admin] Stats failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

router.get("/tenants/:id/appointments", async (req, res) => {
  try {
    const tenantId = req.params.id;
    const { status, from, to } = req.query;

    let query = getSupabase().from("appointments").select("*").eq("tenant_id", tenantId);

    if (status) query = query.eq("status", status);
    if (from) query = query.gte("scheduled_at", `${from}T00:00:00.000Z`);
    if (to) query = query.lte("scheduled_at", `${to}T23:59:59.999Z`);

    const { data, error } = await query;
    if (error) throw error;

    const rows = data || [];
    const grouped = rows.reduce(
      (acc, row) => {
        const key = row.status || "scheduled";
        acc[key] = (acc[key] || 0) + 1;
        return acc;
      },
      {
        scheduled: 0,
        completed: 0,
        no_show: 0,
        cancelled: 0,
        rescheduled: 0,
      },
    );

    const hotLeads = rows.filter((row) => row.status !== "cancelled").length;
    const bookingRate = hotLeads > 0 ? grouped.scheduled / hotLeads : 0;

    res.json({
      total: rows.length,
      scheduled: grouped.scheduled,
      completed: grouped.completed,
      no_shows: grouped.no_show,
      cancelled: grouped.cancelled,
      rescheduled: grouped.rescheduled,
      bookingRate,
      rows,
    });
  } catch (error) {
    console.error("[Admin] Appointments failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

router.get("/tenants/:id/nurture", async (req, res) => {
  try {
    const tenantId = req.params.id;

    const { data, error } = await getSupabase()
      .from("nurture_entries")
      .select("status")
      .eq("tenant_id", tenantId);

    if (error) throw error;

    const rows = data || [];
    const stats = {
      active: 0,
      completed: 0,
      cancelled: 0,
      requalified: 0,
    };

    for (const row of rows) {
      if (stats[row.status] !== undefined) stats[row.status] += 1;
    }

    res.json(stats);
  } catch (error) {
    console.error("[Admin] Nurture stats failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

router.get("/tenants/:id/reminders", async (req, res) => {
  try {
    const tenantId = req.params.id;
    const tenant = await tenantService.getTenantById(tenantId);
    if (!tenant) return res.status(404).json({ error: "Tenant not found" });
    const services = tenantServicesFactory.getServicesForTenant(tenant);

    const pending = (await services?.reminderEngine?.getPendingCount?.()) || 0;

    const { data, error } = await getSupabase()
      .from("appointments")
      .select("reminder_24h_sent, reminder_1h_sent, reminder_15min_sent")
      .eq("tenant_id", tenantId);

    if (error) throw error;

    const sentToday = (data || []).reduce(
      (acc, row) =>
        acc +
        Number(Boolean(row.reminder_24h_sent)) +
        Number(Boolean(row.reminder_1h_sent)) +
        Number(Boolean(row.reminder_15min_sent)),
      0,
    );

    const expected = (data || []).length * 3;
    const deliveryRate = expected > 0 ? sentToday / expected : 0;

    res.json({ pending, sent_today: sentToday, delivery_rate: deliveryRate });
  } catch (error) {
    console.error("[Admin] Reminder stats failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

router.get("/tenants/:id/leads", async (req, res) => {
  try {
    const tenantId = req.params.id;

    const { data: leads, error: leadsError } = await getSupabase()
      .from("leads")
      .select("phone, name, score, conversation_id, created_at")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false });

    if (leadsError) throw leadsError;

    const enriched = await Promise.all(
      (leads || []).map(async (lead) => {
        const [appointmentRes, nurtureRes, conversationRes] = await Promise.all([
          getSupabase()
            .from("appointments")
            .select("status")
            .eq("tenant_id", tenantId)
            .eq("lead_phone", lead.phone)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          getSupabase()
            .from("nurture_entries")
            .select("status")
            .eq("tenant_id", tenantId)
            .eq("lead_phone", lead.phone)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          getSupabase()
            .from("conversations")
            .select("created_at")
            .eq("id", lead.conversation_id)
            .maybeSingle(),
        ]);

        return {
          phone: lead.phone,
          name: lead.name,
          score: lead.score,
          appointmentStatus: appointmentRes.data?.status || null,
          nurtureStatus: nurtureRes.data?.status || null,
          lastActivity:
            conversationRes.data?.created_at ||
            lead.created_at ||
            null,
        };
      }),
    );

    res.json(enriched);
  } catch (error) {
    console.error("[Admin] Leads view failed:", error.message);
    res.status(500).json({ error: error.message });
  }
});

router.setTenantService = (sharedTenantService) => {
  tenantService = sharedTenantService;
};

router.setTenantServicesFactory = (sharedTenantServicesFactory) => {
  tenantServicesFactory = sharedTenantServicesFactory;
};

module.exports = router;
