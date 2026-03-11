/**
 * Speed-to-Lead Agent - Main Entry Point (Multi-Tenant)
 * Express server with webhook endpoints scoped per tenant
 */

require("dotenv").config({ path: "./config/.env" });

const crypto = require("crypto");
const express = require("express");
const helmet = require("helmet");
const Redis = require("ioredis");
const WhatsAppClient = require("./integrations/messaging/whatsapp");
const TwilioClient = require("./integrations/messaging/twilio");
const CalComClient = require("./integrations/calendar/calcom");
const CalendlyClient = require("./integrations/calendar/calendly");
const TenantService = require("./services/tenant-service");
const TenantServicesFactory = require("./services/tenant-services-factory");
const runtimeStatus = require("./services/runtime-status");
const adminRouter = require("./routes/admin");
const { getSupabase } = require("./lib/supabase");

const EVENT_DEDUP_TTL_MS = Number(
  process.env.EVENT_DEDUP_TTL_MS || 15 * 60 * 1000,
);
const EVENT_DEDUP_MAX_SIZE = Number(process.env.EVENT_DEDUP_MAX_SIZE || 5000);
const processedEvents = new Map();
const activeWorkers = new Map();
const healthRedis = new Redis(process.env.REDIS_URL);
const tenantService = new TenantService();
const tenantServicesFactory = new TenantServicesFactory();
let workerBootstrapTimer = null;

// Share the same TenantService instance with admin routes to keep caches in sync
if (typeof adminRouter.setTenantService === "function") {
  adminRouter.setTenantService(tenantService);
} else {
  console.warn(
    "[Admin] Router missing setTenantService hook; tenant cache sync may be degraded",
  );
}
if (typeof adminRouter.setTenantServicesFactory === "function") {
  adminRouter.setTenantServicesFactory(tenantServicesFactory);
} else {
  console.warn(
    "[Admin] Router missing setTenantServicesFactory hook; service cache invalidation may be degraded",
  );
}

const app = express();
app.set("trust proxy", true);

function rawBodySaver(req, res, buf) {
  if (buf && buf.length) {
    req.rawBody = buf.toString("utf8");
  }
}

app.use(helmet());
app.use(express.json({ verify: rawBodySaver }));
app.use(express.urlencoded({ extended: true, verify: rawBodySaver }));

function stopWorkerSet(workers) {
  if (!workers) return;
  workers.reminderEngine?.stopPolling?.();
  workers.nurtureEngine?.stopPolling?.();
  workers.noshowHandler?.stopPolling?.();
}

function startWorkersForTenant(tenant, services) {
  if (!tenant?.id || !services) return;

  const existing = activeWorkers.get(tenant.id);
  const workersChanged =
    !existing ||
    existing.reminderEngine !== services.reminderEngine ||
    existing.nurtureEngine !== services.nurtureEngine ||
    existing.noshowHandler !== services.noshowHandler;

  if (!workersChanged) return;

  stopWorkerSet(existing);

  services.reminderEngine?.startPolling?.();
  services.nurtureEngine?.startPolling?.();
  services.noshowHandler?.startPolling?.();

  activeWorkers.set(tenant.id, {
    reminderEngine: services.reminderEngine,
    nurtureEngine: services.nurtureEngine,
    noshowHandler: services.noshowHandler,
  });
}

async function bootstrapActiveTenantWorkers(phase = "bootstrap") {
  runtimeStatus.markWorkerPhaseStart(phase);

  try {
    const tenants =
      (await tenantService.getAllActiveTenants({ throwOnError: true })) || [];
    for (const tenant of tenants) {
      const services = tenantServicesFactory.getServicesForTenant(tenant);
      startWorkersForTenant(tenant, services);
    }

    runtimeStatus.markWorkerPhaseSuccess(phase, {
      tenant_count: tenants.length,
      active_worker_sets: activeWorkers.size,
    });
  } catch (error) {
    runtimeStatus.markWorkerPhaseFailure(phase, error, {
      active_worker_sets: activeWorkers.size,
    });
    console.warn(`[Workers] ${phase} failed:`, error.message);
  }
}

function startWorkerBootstrapLoop() {
  bootstrapActiveTenantWorkers("bootstrap");
  const reconcileIntervalMs = Number(
    process.env.WORKER_RECONCILE_INTERVAL_MS || 5 * 60 * 1000,
  );
  runtimeStatus.setReconcileTimerActive(true);
  if (workerBootstrapTimer) clearInterval(workerBootstrapTimer);
  workerBootstrapTimer = setInterval(() => {
    bootstrapActiveTenantWorkers("reconcile");
  }, reconcileIntervalMs);
  workerBootstrapTimer.unref?.();
}

// ───────────────────────────── Utility helpers ─────────────────────────────

function getHeader(req, headerName) {
  const value = req.headers?.[headerName.toLowerCase()];
  if (Array.isArray(value)) return value[0];
  return value;
}

function getRequestRawBody(req) {
  if (typeof req.rawBody === "string") return req.rawBody;
  if (typeof req.body === "string") return req.body;
  return JSON.stringify(req.body || {});
}

function getExternalRequestUrl(req) {
  const forwardedProto = getHeader(req, "x-forwarded-proto");
  const forwardedHost = getHeader(req, "x-forwarded-host");

  const protocol =
    typeof forwardedProto === "string" && forwardedProto.length > 0
      ? forwardedProto.split(",")[0].trim()
      : req.protocol;
  const host =
    typeof forwardedHost === "string" && forwardedHost.length > 0
      ? forwardedHost.split(",")[0].trim()
      : req.get("host");

  return `${protocol}://${host}${req.originalUrl}`;
}

function safeCompare(valueA, valueB) {
  if (typeof valueA !== "string" || typeof valueB !== "string") return false;
  const a = Buffer.from(valueA);
  const b = Buffer.from(valueB);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function stripSha256Prefix(signature = "") {
  return signature.replace(/^sha256=/i, "");
}

function parseKeyValueHeader(headerValue = "") {
  return headerValue.split(",").reduce((acc, part) => {
    const [key, ...rest] = part.split("=");
    if (!key || rest.length === 0) return acc;
    acc[key.trim()] = rest.join("=").trim();
    return acc;
  }, {});
}

function shouldValidateSignatures() {
  return process.env.WEBHOOK_VALIDATE_SIGNATURES !== "false";
}

function verifyHmacSha256Hex(payload, secret, signatureHex) {
  if (!payload || !secret || !signatureHex) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex");
  return safeCompare(expected.toLowerCase(), signatureHex.toLowerCase());
}

function verifySharedWebhookSecret(req, expectedSecret, label = "Webhook") {
  const incomingSecret = getHeader(req, "x-webhook-secret");
  if (!expectedSecret) {
    console.warn(
      `[${label}] Secret validation failed: missing configured secret`,
    );
    return false;
  }
  if (!incomingSecret) {
    console.warn(
      `[${label}] Secret validation failed: missing x-webhook-secret header`,
    );
    return false;
  }
  return safeCompare(incomingSecret, expectedSecret);
}

function verifyMetaWebhookSignature(
  req,
  tenantSecrets,
  label = "Meta",
  fallbackSecret = "",
) {
  if (!shouldValidateSignatures()) return true;

  const signature = getHeader(req, "x-hub-signature-256");
  const appSecret =
    tenantSecrets?.meta_app_secret ||
    process.env.META_APP_SECRET ||
    process.env.WHATSAPP_APP_SECRET ||
    process.env.FACEBOOK_APP_SECRET;

  if (signature && appSecret) {
    return WhatsAppClient.verifySignature(
      signature,
      getRequestRawBody(req),
      appSecret,
    );
  }

  if (fallbackSecret) {
    return verifySharedWebhookSecret(req, fallbackSecret, label);
  }

  console.warn(
    `[${label}] Validation enabled but no compatible signature/secret configuration found`,
  );
  return false;
}

function verifyCalendlyWebhookSignature(req, tenantConfig, tenantSecrets) {
  if (!shouldValidateSignatures()) return true;

  const signingKey =
    tenantSecrets?.calendly_webhook_signing_key ||
    process.env.CALENDLY_WEBHOOK_SIGNING_KEY ||
    tenantConfig.calendar?.calendly?.webhook_signing_key;
  const signatureHeader = getHeader(req, "calendly-webhook-signature");
  if (signingKey && signatureHeader) {
    const parsed = parseKeyValueHeader(signatureHeader);
    const timestamp = parsed.t || parsed.timestamp;
    const signature = parsed.v1 || parsed.signature || signatureHeader;
    const payload = timestamp
      ? `${timestamp}.${getRequestRawBody(req)}`
      : getRequestRawBody(req);
    return verifyHmacSha256Hex(
      payload,
      signingKey,
      stripSha256Prefix(signature),
    );
  }

  const fallbackSecret =
    tenantSecrets?.calendar_webhook_secret ||
    process.env.CALENDAR_WEBHOOK_SECRET ||
    tenantConfig.calendar?.webhook_secret;
  return verifySharedWebhookSecret(req, fallbackSecret, "Calendly");
}

function verifyCalcomWebhookSignature(req, tenantConfig, tenantSecrets) {
  if (!shouldValidateSignatures()) return true;

  const secret =
    tenantSecrets?.calcom_webhook_secret ||
    process.env.CALCOM_WEBHOOK_SECRET ||
    tenantConfig.calendar?.calcom?.webhook_secret;
  const signatureHeader =
    getHeader(req, "x-cal-signature-256") ||
    getHeader(req, "x-cal-signature") ||
    getHeader(req, "x-signature");

  if (secret && signatureHeader) {
    return verifyHmacSha256Hex(
      getRequestRawBody(req),
      secret,
      stripSha256Prefix(signatureHeader),
    );
  }

  const fallbackSecret =
    tenantSecrets?.calendar_webhook_secret ||
    process.env.CALENDAR_WEBHOOK_SECRET ||
    tenantConfig.calendar?.webhook_secret;
  return verifySharedWebhookSecret(req, fallbackSecret, "Cal.com");
}

function isDuplicateEvent(eventKey) {
  if (!eventKey) return false;

  const now = Date.now();
  for (const [key, seenAt] of processedEvents) {
    if (now - seenAt > EVENT_DEDUP_TTL_MS) {
      processedEvents.delete(key);
    }
  }

  const existing = processedEvents.get(eventKey);
  if (existing && now - existing <= EVENT_DEDUP_TTL_MS) {
    return true;
  }

  // Evict oldest entries if map exceeds max size to prevent unbounded growth
  if (processedEvents.size >= EVENT_DEDUP_MAX_SIZE) {
    const keysToDelete = [];
    const targetSize = Math.max(Math.floor(EVENT_DEDUP_MAX_SIZE * 0.8), 1);
    const keysNeeded = processedEvents.size - targetSize + 1;
    for (const [key] of processedEvents) {
      keysToDelete.push(key);
      if (keysToDelete.length >= keysNeeded) break;
    }
    for (const key of keysToDelete) {
      processedEvents.delete(key);
    }
  }

  processedEvents.set(eventKey, now);
  return false;
}

function maskPhone(phone) {
  if (!phone) return "unknown";
  const digits = String(phone).replace(/\D/g, "");
  if (!digits) return "unknown";
  if (digits.length <= 4) return `***${digits}`;
  return `+${digits.slice(0, 2)}***${digits.slice(-2)}`;
}

function sanitizeLogText(text, maxLength = 120) {
  if (typeof text !== "string") return "";
  const compact = text.replace(/\s+/g, " ").trim();
  return compact.length > maxLength
    ? `${compact.slice(0, maxLength)}...`
    : compact;
}

function applyIngressRouteHeaders(req, res, tenantSlug) {
  if (tenantSlug) {
    res.set("x-tenant-slug", tenantSlug);
  }

  if (req.legacyRouteMode) {
    res.set("x-legacy-route-mode", req.legacyRouteMode);
  }
}

// ───────────────────────────── Tenant middleware ─────────────────────────────

async function resolveTenant(req, res, next) {
  const { tenantSlug } = req.params;
  try {
    const tenant = await tenantService.getTenantBySlug(tenantSlug);
    if (!tenant || tenant.status !== "active") {
      return res.status(404).json({ error: "Unknown or inactive tenant" });
    }
    req.tenant = tenant;
    req.tenantConfig = tenant.config || {};
    req.tenantSecrets = tenant.secrets || {};
    req.services = tenantServicesFactory.getServicesForTenant(tenant);
    applyIngressRouteHeaders(req, res, tenant.slug);
    startWorkersForTenant(tenant, req.services);
    next();
  } catch (error) {
    console.error(
      `[Tenant] Resolution failed for slug=${tenantSlug}:`,
      error.message,
    );
    return res.status(500).json({ error: "Tenant resolution failed" });
  }
}

// ───────────────────────────── Admin routes ─────────────────────────────

app.use("/admin", adminRouter);

// ───────────────────────────── Health check ─────────────────────────────

app.get("/health", async (req, res) => {
  try {
    const ping = await healthRedis.ping();
    runtimeStatus.setDependency("redis", {
      status: ping === "PONG" ? "up" : "down",
      reason: ping === "PONG" ? null : `Unexpected Redis ping response: ${ping}`,
    });
  } catch (error) {
    runtimeStatus.setDependency("redis", {
      status: "down",
      reason: error.message,
    });
  }

  try {
    const supabaseHealthResult = await getSupabase()
      .from("tenants")
      .select("id")
      .limit(1);

    runtimeStatus.setDependency("supabase", {
      status: supabaseHealthResult?.error ? "down" : "up",
      reason: supabaseHealthResult?.error?.message || null,
    });
  } catch (error) {
    runtimeStatus.setDependency("supabase", {
      status: "down",
      reason: error.message,
    });
  }

  const snapshot = runtimeStatus.getHealthSnapshot({ uptime: process.uptime() });
  res.status(snapshot.status === "ok" ? 200 : 503).json(snapshot);
});

// ───────────────────────────── WhatsApp Webhook ─────────────────────────────

app.get("/webhook/:tenantSlug/whatsapp", resolveTenant, (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  const expectedToken =
    req.tenantSecrets.whatsapp_webhook_verify_token ||
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;

  if (mode === "subscribe" && expectedToken && token === expectedToken) {
    console.log(`[${req.tenant.slug}] WhatsApp webhook verified`);
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
});

app.post("/webhook/:tenantSlug/whatsapp", resolveTenant, async (req, res) => {
  const { tenant, tenantConfig, tenantSecrets, services } = req;
  try {
    if (
      !verifyMetaWebhookSignature(
        req,
        tenantSecrets,
        "WhatsApp",
        tenantSecrets.whatsapp_webhook_secret ||
          tenantConfig.lead_sources?.whatsapp_inbound?.webhook_secret,
      )
    ) {
      return res.sendStatus(401);
    }

    const message = WhatsAppClient.parseWebhook(req.body);
    if (!message || !message.text) return res.sendStatus(200);

    const eventKey = `${tenant.slug}:wa:${message.messageId || ""}:${message.from || ""}`;
    if (isDuplicateEvent(eventKey)) {
      console.log(`[${tenant.slug}][WhatsApp] Duplicate event ignored`);
      return res.sendStatus(200);
    }

    console.log(
      `[${tenant.slug}][WhatsApp] Message from ${maskPhone(message.from)}: ${sanitizeLogText(message.text)}`,
    );

    const response = await services.qualificationEngine.processMessage(
      message.from,
      message.text,
      {
        source: "whatsapp",
        name: message.contact?.name,
        phone: message.from,
      },
    );

    await services.whatsapp.sendText(message.from, response.text);
    await services.whatsapp.markAsRead(message.messageId);

    await processConversationOutcome(req, message.from, response, {
      source: "whatsapp",
      name: message.contact?.name,
      phone: message.from,
    });

    return res.sendStatus(200);
  } catch (error) {
    console.error(`[${tenant.slug}] WhatsApp webhook error:`, error);
    return res.sendStatus(500);
  }
});

// ───────────────────────────── Twilio Webhook ─────────────────────────────

app.post("/webhook/:tenantSlug/twilio", resolveTenant, async (req, res) => {
  const { tenant, tenantConfig, tenantSecrets, services } = req;
  try {
    const externalUrl = getExternalRequestUrl(req);
    const signatureHeader = getHeader(req, "x-twilio-signature");
    if (process.env.WEBHOOK_VALIDATE_SIGNATURES === "true") {
      const twilioAuthToken =
        tenantSecrets.twilio_auth_token ||
        tenantConfig.messaging?.twilio?.auth_token ||
        tenantConfig.messaging?.twilio?.authToken;

      if (!twilioAuthToken) {
        console.error(
          `[${tenant.slug}] Twilio webhook validation is enabled but auth token is missing`,
        );
        return res.sendStatus(500);
      }

      if (!signatureHeader) {
        console.warn(`[${tenant.slug}] Missing Twilio signature`);
        return res.sendStatus(401);
      }

      if (
        !TwilioClient.verifySignature(
          signatureHeader,
          externalUrl,
          req.body,
          twilioAuthToken,
        )
      ) {
        console.warn(`[${tenant.slug}] Twilio webhook signature invalid`);
        return res.sendStatus(401);
      }
    }

    const message = TwilioClient.parseWebhook(req.body);
    if (!message || !message.text) return res.sendStatus(200);

    const eventKey = `${tenant.slug}:twilio:${message.messageId || ""}:${message.from || ""}`;
    if (isDuplicateEvent(eventKey)) {
      console.log(`[${tenant.slug}][Twilio SMS] Duplicate event ignored`);
      return res.sendStatus(200);
    }

    console.log(
      `[${tenant.slug}][Twilio SMS] Message from ${maskPhone(message.from)}: ${sanitizeLogText(message.text)}`,
    );

    const response = await services.qualificationEngine.processMessage(
      message.from,
      message.text,
      {
        source: "sms_twilio",
        phone: message.from,
      },
    );

    if (services.twilio?.isConfigured) {
      await services.twilio.sendSMS(message.from, response.text);
    }

    await processConversationOutcome(req, message.from, response, {
      source: "sms_twilio",
      phone: message.from,
    });

    return res.sendStatus(200);
  } catch (error) {
    console.error(`[${tenant.slug}] Twilio webhook error:`, error);
    return res.sendStatus(500);
  }
});

// ───────────────────────────── Facebook Lead Ads ─────────────────────────────

app.post("/webhook/:tenantSlug/facebook", resolveTenant, async (req, res) => {
  const { tenant, tenantConfig, tenantSecrets, services } = req;
  try {
    if (
      !verifyMetaWebhookSignature(
        req,
        tenantSecrets,
        "Facebook",
        tenantSecrets.facebook_webhook_secret ||
          tenantConfig.lead_sources?.facebook?.webhook_secret,
      )
    ) {
      return res.sendStatus(401);
    }

    const leadData = parseFacebookLead(req.body);
    if (!leadData) return res.sendStatus(200);

    if (!leadData.phone) {
      console.warn(
        `[${tenant.slug}][Facebook] Lead missing phone number, skipping`,
      );
      return res.sendStatus(200);
    }

    const eventKey = `${tenant.slug}:facebook:${leadData.leadId || ""}:${leadData.phone || ""}`;
    if (isDuplicateEvent(eventKey)) {
      console.log(`[${tenant.slug}][Facebook] Duplicate lead ignored`);
      return res.sendStatus(200);
    }

    console.log(
      `[${tenant.slug}][Facebook] New lead: ${leadData.name || "Lead"} (${maskPhone(leadData.phone)})`,
    );

    const response = await services.qualificationEngine.processMessage(
      leadData.phone,
      "Hola",
      {
        source: "facebook_lead_ads",
        ...leadData,
      },
    );

    await services.whatsapp.sendText(leadData.phone, response.text);

    await processConversationOutcome(req, leadData.phone, response, {
      name: { first: leadData.firstName, last: leadData.lastName },
      email: leadData.email,
      phone: leadData.phone,
      source: "facebook_lead_ads",
    });

    return res.sendStatus(200);
  } catch (error) {
    console.error(`[${tenant.slug}] Facebook webhook error:`, error);
    return res.sendStatus(500);
  }
});

// ───────────────────────────── Form Webhook ─────────────────────────────

app.post("/webhook/:tenantSlug/form", resolveTenant, async (req, res) => {
  const { tenant, tenantConfig, tenantSecrets, services } = req;
  try {
    const formSecret =
      tenantSecrets.form_webhook_secret ||
      tenantConfig.lead_sources?.landing_page?.webhook_secret;

    if (!verifySharedWebhookSecret(req, formSecret, "Form")) {
      return res.sendStatus(401);
    }

    const eventKey = `${tenant.slug}:form:${req.body.form_id || ""}:${req.body.phone || ""}:${req.body.email || ""}:${req.body.submitted_at || ""}`;
    if (isDuplicateEvent(eventKey)) {
      console.log(`[${tenant.slug}][Form] Duplicate lead ignored`);
      return res.sendStatus(200);
    }

    if (!req.body.phone) {
      console.warn(
        `[${tenant.slug}][Form] Lead missing phone number, skipping`,
      );
      return res.sendStatus(200);
    }

    const leadData = {
      name: req.body.name,
      firstName: req.body.first_name || req.body.name?.split(" ")[0],
      lastName:
        req.body.last_name || req.body.name?.split(" ").slice(1).join(" "),
      email: req.body.email,
      phone: req.body.phone,
      source: "landing_page",
      formId: req.body.form_id,
      utmSource: req.body.utm_source,
      utmCampaign: req.body.utm_campaign,
    };

    console.log(
      `[${tenant.slug}][Form] New lead: ${leadData.name || "Lead"} (${maskPhone(leadData.phone)})`,
    );

    const response = await services.qualificationEngine.processMessage(
      leadData.phone,
      "Hola",
      leadData,
    );

    await services.whatsapp.sendText(leadData.phone, response.text);

    await processConversationOutcome(req, leadData.phone, response, {
      name: { first: leadData.firstName, last: leadData.lastName },
      email: leadData.email,
      phone: leadData.phone,
      source: "landing_page",
    });

    return res.sendStatus(200);
  } catch (error) {
    console.error(`[${tenant.slug}] Form webhook error:`, error);
    return res.sendStatus(500);
  }
});

// ───────────────────────────── Calendar Webhooks ─────────────────────────────

const calendarWebhookHandler = async (req, res, providerOverride) => {
  const { tenant, tenantConfig, tenantSecrets, services } = req;
  try {
    const provider = providerOverride || services.calendarProvider;

    if (
      provider === "calendly" &&
      !verifyCalendlyWebhookSignature(req, tenantConfig, tenantSecrets)
    ) {
      return res.sendStatus(401);
    }

    if (
      (provider === "calcom" || provider === "cal.com") &&
      !verifyCalcomWebhookSignature(req, tenantConfig, tenantSecrets)
    ) {
      return res.sendStatus(401);
    }

    const booking = parseCalendarWebhook(req.body, provider);
    if (!booking) return res.sendStatus(200);

    const eventKey = `${tenant.slug}:calendar:${provider}:${booking.bookingId || ""}:${booking.phone || ""}:${booking.status || ""}`;
    if (isDuplicateEvent(eventKey)) {
      console.log(`[${tenant.slug}][Calendar] Duplicate booking ignored`);
      return res.sendStatus(200);
    }

    const phone = booking.phone;
    if (!phone) {
      console.log(`[${tenant.slug}][Calendar] Booking without phone number`);
      return res.sendStatus(200);
    }

    const appointmentRecord =
      await findAppointmentByExternalBookingId(tenant.id, booking.bookingId);
    const appointmentId = appointmentRecord?.id || null;

    if (booking.status === "cancelled") {
      const reminderId = appointmentId || booking.bookingId;
      await services.reminderEngine?.cancelReminders?.(reminderId);
      if (appointmentId && booking.bookingId && booking.bookingId !== appointmentId) {
        await services.reminderEngine?.cancelReminders?.(booking.bookingId);
      }
      if (appointmentId) {
        await updateAppointmentStatusById(appointmentId, "cancelled");
      }
      await safeUpdateConversationState(services, phone, "abandoned");
      await services.whatsapp.sendText(
        phone,
        "Your appointment cancellation has been received. Reply if you want to pick a new time.",
      );
      return res.sendStatus(200);
    }

    if (booking.status === "completed") {
      if (appointmentId) {
        await services.noshowHandler?.markCompleted?.(appointmentId);
      }
      await safeUpdateConversationState(services, phone, "complete");
      return res.sendStatus(200);
    }

    console.log(
      `[${tenant.slug}][Calendar] Booking confirmed for ${maskPhone(phone)}`,
    );

    const conversation =
      await services.qualificationEngine.getConversation(phone);
    const leadName = conversation?.leadData?.name || booking.name;
    const leadData = {
      name: leadName,
      firstName: conversation?.leadData?.name?.split(" ")[0],
      phone,
      email: booking.email,
      source: provider,
    };

    const resolvedAppointmentId =
      appointmentId ||
      (await createAppointmentFromCalendarEvent({
        tenantId: tenant.id,
        conversationId: conversation?.id || null,
        booking,
        provider,
        leadData,
      }));

    await syncBookingToCRM(req, phone, booking, leadData, provider);
    const reminderId = resolvedAppointmentId || booking.bookingId;
    if (reminderId) {
      await services.reminderEngine?.cancelReminders?.(reminderId);
      if (booking.bookingId && booking.bookingId !== reminderId) {
        await services.reminderEngine?.cancelReminders?.(booking.bookingId);
      }
    }
    if (reminderId) {
      await services.reminderEngine?.scheduleReminders?.(
        reminderId,
        booking.startsAt,
        phone,
        {
          meetingLink: booking.meetingLink,
          config: tenant?.config,
        },
      );
    }
    await services.alerts?.sendBookingAlert?.({
      phone,
      leadName: leadName || "Lead",
      appointmentAt: booking.startsAt,
      meetingLink: booking.meetingLink,
      source: provider,
    });
    await services.whatsapp.sendText(
      phone,
      `You're confirmed for ${formatDate(booking.startsAt)}. ${booking.meetingLink || ""}`,
    );

    return res.sendStatus(200);
  } catch (error) {
    console.error(`[${tenant.slug}] Calendar webhook error:`, error);
    return res.sendStatus(500);
  }
};

app.post("/webhook/:tenantSlug/calendly", resolveTenant, (req, res) =>
  calendarWebhookHandler(req, res, "calendly"),
);
app.post("/webhook/:tenantSlug/calcom", resolveTenant, (req, res) =>
  calendarWebhookHandler(req, res, "calcom"),
);

// ───────────────────────────── CRM sync helpers ─────────────────────────────

async function safeUpdateConversationState(services, phone, state) {
  if (!services?.qualificationEngine || !phone) return false;

  try {
    const conversation = await services.qualificationEngine.getConversation(phone);
    if (!conversation) return false;
    await services.qualificationEngine.conversationManager.updateState(
      phone,
      state,
    );
    return true;
  } catch (error) {
    if (!String(error.message || "").includes("Conversation not found")) {
      console.warn("Conversation state update error:", error.message);
    }
    return false;
  }
}

async function findAppointmentByExternalBookingId(tenantId, externalBookingId) {
  if (!tenantId || !externalBookingId) return null;

  try {
    const supabase = getSupabase();
    const baseQuery = supabase
      .from("appointments")
      .select("*")
      .eq("tenant_id", tenantId)
      .eq("external_booking_id", externalBookingId)
      .order("created_at", { ascending: false })
      .limit(1);

    if (typeof baseQuery.maybeSingle === "function") {
      const { data, error } = await baseQuery.maybeSingle();
      if (error) return null;
      return data || null;
    }

    const { data, error } = await baseQuery.single();
    if (error) return null;
    return data || null;
  } catch (error) {
    return null;
  }
}

async function createAppointmentFromCalendarEvent({
  tenantId,
  conversationId,
  booking,
  provider,
  leadData,
}) {
  if (!tenantId || !booking?.startsAt) return null;

  try {
    const supabase = getSupabase();
    const payload = {
      tenant_id: tenantId,
      lead_phone: leadData?.phone || booking.phone,
      conversation_id: conversationId || null,
      calendar_provider: provider || "calendar",
      external_booking_id: booking.bookingId || null,
      event_type: booking.eventType || booking.title || "appointment",
      scheduled_at: booking.startsAt,
      meeting_link: booking.meetingLink || null,
      lead_name: leadData?.name || booking.name || null,
      lead_email: leadData?.email || booking.email || null,
      status: "scheduled",
    };

    const { data, error } = await supabase
      .from("appointments")
      .insert(payload)
      .select("id")
      .single();

    if (error) return null;
    return data?.id || null;
  } catch (error) {
    return null;
  }
}

async function updateAppointmentStatusById(appointmentId, status) {
  if (!appointmentId) return;

  try {
    await getSupabase()
      .from("appointments")
      .update({ status })
      .eq("id", appointmentId);
  } catch (error) {
    // Supabase may be unavailable in some environments.
  }
}

async function processConversationOutcome(req, phone, response, leadContext = {}) {
  const { services, tenant } = req;

  if (response?.score) {
    await syncToCRM(req, phone, response, leadContext);
  }

  if (response?.action === "booked" && response?.booking) {
    try {
      await services.reminderEngine?.scheduleReminders?.(
        response.booking.appointmentId,
        response.booking.scheduledAt,
        phone,
        {
          meetingLink: response.booking.meetingLink,
          config: tenant?.config,
        },
      );
    } catch (error) {
      console.warn("Reminder scheduling error:", error.message);
    }

    try {
      const conversation = await services.qualificationEngine.getConversation(
        phone,
      );
      await syncBookingToCRM(
        req,
        phone,
        {
          bookingId: response.booking.appointmentId,
          startsAt: response.booking.scheduledAt,
          meetingLink: response.booking.meetingLink,
          title: "appointment",
        },
        {
          ...(conversation?.leadData || {}),
          ...leadContext,
        },
        tenant?.config?.booking?.provider || "calendar",
      );
    } catch (error) {
      console.warn("Booking CRM sync error:", error.message);
    }

    await services.alerts?.sendBookingAlert?.({
      phone,
      leadName: leadContext.name || leadContext.firstName || "Lead",
      appointmentAt: response.booking.scheduledAt,
      meetingLink: response.booking.meetingLink,
      source: leadContext.source || "unknown",
    });
  }
}

async function syncBookingToCRM(req, phone, booking, leadData = {}, provider) {
  const summary = `Booking confirmed: ${booking.title || booking.eventType || "consultation"} (${booking.startsAt || "n/a"})`;

  try {
    await syncToCRM(
      req,
      phone,
      { score: { score: "hot" } },
      {
        ...leadData,
        summary,
        booking_id: booking.bookingId,
        source: provider,
      },
    );

    if (req.services.crmProvider === "gohighlevel") {
      await syncBookingToGHL(req.services, req.tenantConfig, phone, booking);
    }
  } catch (error) {
    console.warn("Booking sync error:", error.message);
  }
}

async function syncBookingToGHL(services, tenantConfig, phone, booking) {
  const ghl = services.gohighlevel;
  if (!ghl?.isConfigured) return;

  const crmConfig = tenantConfig.crm || {};
  const contact = await ghl.findContact(null, phone);
  if (!contact?.id) return;

  if (crmConfig.tags?.booked) {
    await ghl.addTags(contact.id, [crmConfig.tags.booked]);
  }

  if (contact.opportunityId && crmConfig.stage_mappings?.booked) {
    await ghl.updateOpportunityStage(
      contact.opportunityId,
      crmConfig.stage_mappings.booked,
    );
  }

  await ghl.addNote(
    contact.id,
    `Appointment booked: ${booking.startsAt || "n/a"}\nMeeting link: ${booking.meetingLink || "n/a"}`,
  );
}

async function syncToCRM(req, phone, response, leadContext = {}) {
  const { tenantConfig, services } = req;
  try {
    const conversation =
      await services.qualificationEngine.getConversation(phone);
    const leadData = {
      ...leadContext,
      ...(conversation?.leadData || {}),
    };
    const qualificationData = conversation?.qualificationData || {};
    const scoreResult = response?.score || conversation?.score || {};
    const summary =
      response?.summary ||
      (await services.qualificationEngine.getSummary(phone));
    const metrics = await services.qualificationEngine.getMetrics(phone);

    const resolvedName = resolveLeadName(leadData);
    const baseRecord = {
      lead: {
        name: {
          full: resolvedName,
          first: resolvedName?.split(" ")?.[0],
          last: resolvedName?.split(" ").slice(1).join(" "),
        },
        email: leadData.email,
        phone,
        company_name: leadData.company_name,
        source: leadData.source || response.source || "unknown",
      },
      qualification: qualificationData,
      scoring: scoreResult,
      conversation: {
        id: conversation?.id,
        summary,
      },
      metrics: {
        first_response_time: metrics?.firstResponseTimeSeconds
          ? `${metrics.firstResponseTimeSeconds}s`
          : null,
      },
      metadata: {
        source: leadData.source || "unknown",
        state: conversation?.state,
        created_at: conversation?.createdAt,
      },
    };

    if (services.crmProvider === "gohighlevel") {
      await syncToGoHighLevel(
        services,
        tenantConfig,
        baseRecord,
        scoreResult,
        phone,
        resolvedName,
      );
    } else if (services.crmProvider === "pipedrive") {
      await syncToPipedrive(
        services,
        tenantConfig,
        baseRecord,
        scoreResult,
        phone,
        resolvedName,
      );
    } else {
      await syncToHubspot(
        services,
        tenantConfig,
        baseRecord,
        scoreResult,
        phone,
      );
    }

    if (scoreResult.score?.toUpperCase?.() === "HOT") {
      await services.alerts.sendHotLeadAlert({
        phone,
        source: baseRecord.lead.source,
        score: scoreResult,
        leadName: resolvedName,
        summary,
        bookingLink:
          tenantConfig.booking?.calendly_link ||
          tenantConfig.booking?.calcom_link,
      });
    }

    console.log(
      `[CRM] Synced lead ${maskPhone(phone)} - Score: ${scoreResult.score || "unknown"}`,
    );
  } catch (error) {
    console.error("CRM sync error:", error);
  }
}

async function syncToHubspot(
  services,
  tenantConfig,
  baseRecord,
  scoreResult,
  phone,
) {
  const hubspotRecord = {
    ...baseRecord,
    email: baseRecord?.lead?.email,
    phone: baseRecord?.lead?.phone,
    source: baseRecord?.lead?.source,
    name: {
      first: baseRecord?.lead?.name?.first,
      last: baseRecord?.lead?.name?.last,
    },
  };

  const contactResult = await services.hubspot.upsertContact(
    hubspotRecord,
    tenantConfig.crm?.field_mappings || {},
  );

  if (!contactResult?.success) {
    throw new Error(`HubSpot upsert failed: ${contactResult.error}`);
  }

  const contactId = contactResult.contactId;
  if (scoreResult.score?.toLowerCase?.() === "hot") {
    await services.hubspot.createDeal(contactId, {
      name: `Setter Agent - ${new Date().toLocaleDateString()}`,
      stage: tenantConfig.crm?.deal_stage_hot,
    });
  }

  await services.hubspot.logEngagement(contactId, {
    body: `AI Qualification Summary:\n${baseRecord.conversation.summary}`,
  });

  return {
    provider: "hubspot",
    id: contactId,
    phone,
  };
}

async function syncToGoHighLevel(
  services,
  tenantConfig,
  baseRecord,
  scoreResult,
  phone,
  resolvedName,
) {
  const ghl = services.gohighlevel;
  if (!ghl?.isConfigured) return null;

  const crmConfig = tenantConfig.crm || {};
  const contact = await ghl.upsertContact({
    phone,
    firstName: resolvedName?.split(" ")[0] || "",
    lastName: resolvedName?.split(" ").slice(1).join(" ") || "",
    email: baseRecord.lead.email || "",
    locationId: crmConfig.location_id || process.env.GHL_LOCATION_ID,
    customFields: mapFields(baseRecord, crmConfig.field_mappings || {}),
  });

  const contactId = contact.id || contact.contactId || contact._id;
  if (!contactId) return null;

  const scoreTag = crmConfig.tags?.[scoreResult.score];
  if (scoreTag) {
    await ghl.addTags(contactId, [scoreTag]);
  }

  let opportunity = null;
  if (scoreResult.score === "hot") {
    opportunity = await ghl.createOpportunity({
      pipelineId: crmConfig.pipeline_id,
      pipelineStageId: crmConfig.stage_mappings?.qualified,
      contactId,
      name: `${resolvedName || phone} - AI Setter Lead`,
      monetaryValue: 0,
    });
  }

  if (baseRecord.conversation?.summary) {
    await ghl.addNote(contactId, baseRecord.conversation.summary);
  }

  return {
    provider: "gohighlevel",
    id: contactId,
    opportunityId:
      opportunity?.id || opportunity?.opportunity?.id || opportunity?.data?.id,
    phone,
  };
}

async function syncToPipedrive(
  services,
  tenantConfig,
  baseRecord,
  scoreResult,
  phone,
  resolvedName,
) {
  const mappings = tenantConfig.crm?.pipedrive?.field_mappings || {};
  const existingPerson = await services.pipedrive.findPerson(
    baseRecord.lead.email,
    baseRecord.lead.phone,
  );

  let personResult;
  const personPayload = {
    ...baseRecord,
    lead: {
      ...baseRecord.lead,
      name: {
        full: resolvedName,
        first: baseRecord.lead.name.first,
        last: baseRecord.lead.name.last,
      },
    },
  };

  if (existingPerson?.id) {
    personResult = await services.pipedrive.updatePerson(
      existingPerson.id,
      personPayload,
      mappings,
    );
  } else {
    personResult = await services.pipedrive.createPerson(
      personPayload,
      mappings,
    );
  }

  if (!personResult?.success) {
    throw new Error(`Pipedrive person sync failed: ${personResult.error}`);
  }

  const personId =
    existingPerson?.id || personResult.data?.data?.id || personResult.personId;
  const normalizedScore = scoreResult.score?.toLowerCase?.() || "cold";
  const stageMapping = {
    hot: tenantConfig.crm?.pipedrive?.stage_id_hot,
    warm: tenantConfig.crm?.pipedrive?.stage_id_warm,
    cold: tenantConfig.crm?.pipedrive?.stage_id_cold,
  };

  await services.pipedrive.addNote(
    personId,
    `AI Qualification Summary:\n${baseRecord.conversation.summary}`,
  );

  if (normalizedScore === "hot" || normalizedScore === "warm") {
    await services.pipedrive.createDeal(personId, {
      title: `Lead ${normalizedScore.toUpperCase()} - ${resolvedName || phone}`,
      stage_id:
        stageMapping[normalizedScore] ||
        tenantConfig.crm?.pipedrive?.stage_id_hot,
      pipeline_id: tenantConfig.crm?.pipedrive?.pipeline_id,
      expected_close_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10),
    });
  }

  return {
    provider: "pipedrive",
    id: personId,
    phone,
  };
}

// ───────────────────────────── Parsers ─────────────────────────────

function parseCalendarWebhook(payload, provider = "calendly") {
  if (!payload || typeof payload !== "object") return null;

  if (provider === "calcom" || provider === "cal.com") {
    const calcomPayload = CalComClient.parseWebhook(payload);
    if (!calcomPayload) return null;

    const status =
      calcomPayload.eventType === "booking.cancelled"
        ? "cancelled"
        : calcomPayload.eventType === "booking.completed"
          ? "completed"
          : "scheduled";

    return {
      bookingId: calcomPayload.bookingId,
      startsAt: calcomPayload.startsAt,
      phone: calcomPayload.attendee?.phone,
      email: calcomPayload.attendee?.email,
      name: calcomPayload.attendee?.name,
      title: calcomPayload.eventTitle,
      eventType: calcomPayload.eventType,
      meetingLink: calcomPayload.raw?.payload?.meetingUrl,
      status,
      raw: calcomPayload.raw,
    };
  }

  const calendlyPayload = CalendlyClient.parseWebhook(payload);
  if (!calendlyPayload) return null;
  if (!calendlyPayload.attendee?.phone) return null;

  return {
    bookingId: calendlyPayload.bookingId,
    startsAt: calendlyPayload.startsAt,
    phone: calendlyPayload.attendee?.phone,
    email: calendlyPayload.attendee?.email,
    name: calendlyPayload.attendee?.name,
    title: payload.payload?.event_type?.name || "appointment",
    meetingLink:
      payload.payload?.scheduled_event?.location?.join_url ||
      payload.payload?.scheduled_event?.location?.location ||
      null,
    status: calendlyPayload.status,
    raw: payload,
  };
}

function resolveLeadName(leadData = {}) {
  if (!leadData) return "Lead";
  if (typeof leadData.name === "string" && leadData.name.trim())
    return leadData.name.trim();
  if (leadData.name?.first || leadData.name?.last) {
    return `${leadData.name?.first || ""} ${leadData.name?.last || ""}`.trim();
  }
  return leadData.firstName
    ? `${leadData.firstName || ""} ${leadData.lastName || ""}`.trim()
    : "Lead";
}

function mapFields(baseRecord = {}, fieldMappings = {}) {
  const mapped = {};
  for (const [targetField, sourcePath] of Object.entries(fieldMappings)) {
    mapped[targetField] = getByPath(baseRecord, sourcePath);
  }
  return mapped;
}

function getByPath(obj, path) {
  if (!path || typeof path !== "string") return null;
  const parts = path.split(".");
  let current = obj;
  for (const part of parts) {
    if (current == null) return null;
    current = current[part];
  }
  return current ?? null;
}

function parseFacebookLead(body) {
  try {
    const entry = body.entry?.[0];
    const changes = entry?.changes?.[0];
    const leadgenId = changes?.value?.leadgen_id;

    if (!leadgenId) return null;

    const fieldData = changes.value.field_data || [];

    const getField = (name) =>
      fieldData.find((f) => f.name === name)?.values?.[0];

    return {
      leadId: leadgenId,
      name: getField("full_name"),
      firstName: getField("first_name"),
      lastName: getField("last_name"),
      email: getField("email"),
      phone: getField("phone_number"),
      formId: changes.value.form_id,
    };
  } catch (error) {
    console.error("Error parsing Facebook lead:", error);
    return null;
  }
}

function formatDate(isoString) {
  const date = new Date(isoString);
  return date.toLocaleDateString("es-CL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// ───────────────────────────── Legacy routes (backward compat) ──────────
// When LEGACY_TENANT_SLUG is set, old un-scoped webhook URLs are proxied
// to the specified tenant. This allows a zero-downtime migration.

const LEGACY_TENANT_SLUG = process.env.LEGACY_TENANT_SLUG;
runtimeStatus.setLegacyRouteMode({ mode: "disabled" });
if (LEGACY_TENANT_SLUG) {
  const legacyTenantMiddleware = (req, res, next) => {
    req.params = req.params || {};
    req.params.tenantSlug = LEGACY_TENANT_SLUG;
    req.legacyRouteMode = "migration-only";
    resolveTenant(req, res, next);
  };

  app.get("/webhook/whatsapp", legacyTenantMiddleware, (req, res) => {
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];
    const expectedToken =
      req.tenantSecrets.whatsapp_webhook_verify_token ||
      process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
    if (mode === "subscribe" && expectedToken && token === expectedToken) {
      res.status(200).send(challenge);
    } else {
      res.sendStatus(403);
    }
  });

  // Legacy POST routes: resolve tenant then redirect internally to the
  // tenant-scoped handler by rewriting the URL before Express re-routes.
  const legacyWebhookPaths = [
    "whatsapp",
    "twilio",
    "facebook",
    "form",
    "calendly",
    "calcom",
  ];

  // Guard against infinite recursion if LEGACY_TENANT_SLUG matches a webhook path
  if (legacyWebhookPaths.includes(LEGACY_TENANT_SLUG)) {
    runtimeStatus.setLegacyRouteMode({
      mode: "disabled",
      tenantSlug: LEGACY_TENANT_SLUG,
      conflict: true,
      reason: "LEGACY_TENANT_SLUG conflicts with webhook path names",
    });
    console.error(
      `[Legacy] LEGACY_TENANT_SLUG="${LEGACY_TENANT_SLUG}" conflicts with webhook path names. Legacy routes disabled.`,
    );
  } else {
    runtimeStatus.setLegacyRouteMode({
      mode: "migration-only",
      tenantSlug: LEGACY_TENANT_SLUG,
    });

    for (const webhookPath of legacyWebhookPaths) {
      app.post(`/webhook/${webhookPath}`, (req, res) => {
        // Rewrite the URL so Express matches the tenant-scoped route
        req.legacyRouteMode = "migration-only";
        req.url = `/webhook/${LEGACY_TENANT_SLUG}/${webhookPath}`;
        req.params = { tenantSlug: LEGACY_TENANT_SLUG };
        app.handle(req, res);
      });
    }

    console.log(`[Legacy] Routes aliased to tenant: ${LEGACY_TENANT_SLUG}`);
  }
}

// ───────────────────────────── Start server ─────────────────────────────

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Setter Agent (multi-tenant) running on port ${PORT}`);
  startWorkerBootstrapLoop();
});

// Graceful shutdown
process.on("SIGTERM", async () => {
  console.log("Shutting down...");
  try {
    for (const [, workers] of activeWorkers) {
      workers.reminderEngine?.stopPolling?.();
      workers.nurtureEngine?.stopPolling?.();
      workers.noshowHandler?.stopPolling?.();
    }
    activeWorkers.clear();
    if (workerBootstrapTimer) {
      clearInterval(workerBootstrapTimer);
      workerBootstrapTimer = null;
    }
    runtimeStatus.setReconcileTimerActive(false);
    tenantServicesFactory.clearCache();
    await healthRedis.quit();
  } catch (err) {
    console.warn("Error during shutdown cleanup:", err.message);
  }
  process.exit(0);
});

module.exports = app;

// Exported for testing
module.exports._internals = {
  tenantService,
  tenantServicesFactory,
  resolveTenant,
  isDuplicateEvent,
  processedEvents,
  EVENT_DEDUP_MAX_SIZE,
  maskPhone,
  sanitizeLogText,
  verifyMetaWebhookSignature,
  verifySharedWebhookSecret,
  resolveLeadName,
  mapFields,
  parseFacebookLead,
  parseCalendarWebhook,
  formatDate,
};
