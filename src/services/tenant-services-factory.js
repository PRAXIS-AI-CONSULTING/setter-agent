/**
 * Tenant Services Factory
 * Instantiates and caches tenant-scoped service clients.
 */

const QualificationEngine = require("../workflows/qualification-engine");
const WhatsAppClient = require("../integrations/messaging/whatsapp");
const TwilioClient = require("../integrations/messaging/twilio");
const HubSpotClient = require("../integrations/crm/hubspot");
const PipedriveClient = require("../integrations/crm/pipedrive");
const GoHighLevelClient = require("../integrations/crm/gohighlevel");
const BookingManager = require("../integrations/calendar/booking-manager");
const AlertsService = require("../workflows/alerts");
const ReminderEngine = require("../workflows/reminder-engine");
const NurtureEngine = require("../workflows/nurture-engine");
const NoShowHandler = require("../workflows/noshow-handler");

const SERVICE_CACHE_TTL_MS = 10 * 60 * 1000;

class TenantServicesFactory {
  constructor() {
    this.cache = new Map();
    this.buildLocks = new Set();
  }

  getServicesForTenant(tenant) {
    const cached = this.cache.get(tenant.id);
    if (cached && Date.now() - cached.ts < SERVICE_CACHE_TTL_MS) {
      return cached.services;
    }

    if (this.buildLocks.has(tenant.id)) {
      const latest = this.cache.get(tenant.id);
      if (latest && Date.now() - latest.ts < SERVICE_CACHE_TTL_MS) {
        return latest.services;
      }
    }

    this.buildLocks.add(tenant.id);
    try {
      const latest = this.cache.get(tenant.id);
      if (latest && Date.now() - latest.ts < SERVICE_CACHE_TTL_MS) {
        return latest.services;
      }

      const staleServices = latest?.services;
      const services = this.buildServices(tenant);
      this.cache.set(tenant.id, { services, ts: Date.now() });

      if (staleServices && staleServices !== services) {
        this.closeServices(staleServices);
      }

      services.alerts?.startDailySummaryScheduler?.();
      services.alerts?.startWeeklySummaryScheduler?.();
      return services;
    } finally {
      this.buildLocks.delete(tenant.id);
    }
  }

  buildServices(tenant) {
    const config = tenant.config || {};
    const secrets = tenant.secrets || {};

    const whatsapp = new WhatsAppClient({
      provider: config.messaging?.whatsapp_provider || "360dialog",
      apiKey: secrets.whatsapp_api_key,
      phoneNumberId: secrets.whatsapp_phone_number_id,
      defaultCountryCode: config.messaging?.default_country_code || "56",
    });

    const twilio = new TwilioClient({
      accountSid:
        secrets.twilio_account_sid || config.messaging?.twilio?.account_sid,
      authToken:
        secrets.twilio_auth_token || config.messaging?.twilio?.auth_token,
      from: config.messaging?.twilio?.from,
    });

    const hubspot = new HubSpotClient({
      apiKey: secrets.hubspot_api_key || config.crm?.hubspot_api_key,
      portalId: secrets.hubspot_portal_id || config.crm?.hubspot_portal_id,
    });

    const pipedrive = new PipedriveClient({
      apiKey: secrets.pipedrive_api_key || config.crm?.pipedrive?.api_key,
      domain: config.crm?.pipedrive?.domain || "api.pipedrive.com",
    });

    const gohighlevel =
      (config.crm?.provider || "").toLowerCase() === "gohighlevel"
        ? new GoHighLevelClient({
            apiKey: secrets.ghl_api_key || config.crm?.api_key,
            locationId:
              secrets.ghl_location_id ||
              config.crm?.location_id ||
              process.env.GHL_LOCATION_ID,
          })
        : null;

    const bookingConfig = {
      ...(config.calendar || {}),
      ...(config.booking || {}),
    };

    const bookingManager = new BookingManager({
      calendarConfig: bookingConfig,
      tenantId: tenant.id,
    });

    const qualificationEngine = new QualificationEngine({
      openaiApiKey: secrets.openai_api_key || process.env.OPENAI_API_KEY,
      model: config.model || process.env.OPENAI_MODEL || "gpt-4o-mini",
      redisUrl: process.env.REDIS_URL,
      industry: config.company?.industry || "coaching",
      tenantId: tenant.id,
      bookingManager,
      ...config,
    });

    const messagingClient = whatsapp?.isConfigured ? whatsapp : twilio;

    const reminderEngine = new ReminderEngine({
      redisUrl: process.env.REDIS_URL,
      tenantId: tenant.id,
      messagingClient,
      reminderConfig: config.reminders,
      companyConfig: config.company,
    });

    const nurtureEngine = new NurtureEngine({
      redisUrl: process.env.REDIS_URL,
      tenantId: tenant.id,
      messagingClient,
      conversationManager: qualificationEngine.conversationManager,
      qualificationEngine,
      nurtureConfig: config.nurture,
      companyConfig: config.company,
    });

    const noshowHandler = new NoShowHandler({
      tenantId: tenant.id,
      messagingClient,
      bookingManager,
      conversationManager: qualificationEngine.conversationManager,
      noshowConfig: config.noshow,
      companyConfig: config.company,
      nurtureEngine,
      reminderEngine,
    });

    qualificationEngine.nurtureEngine = nurtureEngine;
    qualificationEngine.noshowHandler = noshowHandler;

    const alerts = new AlertsService({
      ...config,
      whatsappClient: whatsapp,
      twilioClient: twilio,
      conversationManager: qualificationEngine.conversationManager,
      reminderEngine,
      nurtureEngine,
      tenantId: tenant.id,
    });

    const crmProvider = (config.crm?.provider || "hubspot").toLowerCase();
    const calendarProvider = (
      config.booking?.provider ||
      config.calendar?.provider ||
      "calendly"
    ).toLowerCase();

    return {
      qualificationEngine,
      bookingManager,
      reminderEngine,
      nurtureEngine,
      noshowHandler,
      whatsapp,
      twilio,
      hubspot,
      pipedrive,
      gohighlevel,
      alerts,
      crmProvider,
      calendarProvider,
    };
  }

  closeServices(services) {
    const closeOps = [
      ["qualificationEngine", () => services?.qualificationEngine?.close?.()],
      ["alerts", () => services?.alerts?.stopDailySummaryScheduler?.()],
      ["alerts-weekly", () => services?.alerts?.stopWeeklySummaryScheduler?.()],
      ["reminderEngine", () => services?.reminderEngine?.close?.()],
      ["nurtureEngine", () => services?.nurtureEngine?.close?.()],
      ["noshowHandler", () => services?.noshowHandler?.stopPolling?.()],
    ];

    for (const [name, closeOp] of closeOps) {
      try {
        closeOp();
      } catch (err) {
        console.warn(
          `[TenantServicesFactory] Error closing ${name}:`,
          err.message,
        );
      }
    }
  }

  invalidate(tenantId) {
    const cached = this.cache.get(tenantId);
    if (cached) {
      this.closeServices(cached.services);
    }
    this.cache.delete(tenantId);
  }

  clearCache() {
    for (const [, cached] of this.cache) {
      this.closeServices(cached.services);
    }
    this.cache.clear();
  }
}

module.exports = TenantServicesFactory;
