/**
 * Alerts and reporting orchestration.
 */

const nodemailer = require("nodemailer");
const { getSupabase } = require("../lib/supabase");

class AlertsService {
  constructor(config = {}) {
    this.config = config;
    this.whatsappClient = config.whatsappClient;
    this.twilioClient = config.twilioClient;
    this.conversationManager = config.conversationManager;
    this.reminderEngine = config.reminderEngine;
    this.nurtureEngine = config.nurtureEngine;
    this.tenantId = config.tenantId;
    this.timeZone =
      config.timeZone || config.company?.timezone || "America/New_York";
    this.notificationConfig = config.notifications || {};
    this.summaryTimer = null;
    this.weeklyTimer = null;
    this.summarySentDate = null;
    this.weeklySentLabel = null;
    this.weeklyDispatchInProgress = false;
    this.transporter = this.createTransporter(config);
  }

  createTransporter(config) {
    const emailConfig = config.notifications?.email || {};
    const host = emailConfig.smtp_host || process.env.SMTP_HOST;
    const port = Number(emailConfig.smtp_port || process.env.SMTP_PORT);
    const user = emailConfig.smtp_user || process.env.SMTP_USER;
    const pass = emailConfig.smtp_pass || process.env.SMTP_PASSWORD;
    const from = emailConfig.from || process.env.SMTP_FROM;

    if (!host || !port || !user || !pass || !from) return null;

    return nodemailer.createTransport({
      host,
      port,
      secure: emailConfig.secure ?? port === 465,
      auth: { user, pass },
    });
  }

  get hotLeadConfig() {
    return this.notificationConfig.hot_lead_alert || {};
  }

  get bookingAlertConfig() {
    return this.notificationConfig.booking_alert || {};
  }

  get noShowAlertConfig() {
    return this.notificationConfig.noshow_alert || {};
  }

  get dailySummaryConfig() {
    return this.notificationConfig.daily_summary || {};
  }

  get weeklySummaryConfig() {
    return this.notificationConfig.weekly_summary || {};
  }

  async sendHotLeadAlert(payload = {}) {
    const config = this.hotLeadConfig;
    if (!config.enabled || !payload.score?.score) return;
    if (String(payload.score.score).toUpperCase() !== "HOT") return;

    const message = this.buildHotLeadMessage(payload);
    const recipientConfig = this.normalizeRecipientConfig(config.recipients || []);

    await Promise.all([
      this.sendWhatsAppAlerts(recipientConfig.whatsapp, message),
      this.sendEmailAlerts(
        recipientConfig.email,
        "Hot lead detected",
        message,
        this.hotLeadHtml(payload),
      ),
    ]);
  }

  async sendBookingAlert(payload = {}) {
    const config = this.bookingAlertConfig;
    if (!config.enabled) return;

    const message = this.buildBookingAlertMessage(payload);
    const recipients = this.normalizeRecipientConfig(config.recipients || []);

    await Promise.all([
      this.sendWhatsAppAlerts(recipients.whatsapp, message),
      this.sendEmailAlerts(
        recipients.email,
        "New appointment booked",
        message,
        this.bookingAlertHtml(payload),
      ),
    ]);
  }

  async sendNoShowAlert(payload = {}) {
    const config = this.noShowAlertConfig;
    if (!config.enabled) return;

    const message = this.buildNoShowAlertMessage(payload);
    const recipients = this.normalizeRecipientConfig(config.recipients || []);

    await Promise.all([
      this.sendWhatsAppAlerts(recipients.whatsapp, message),
      this.sendEmailAlerts(
        recipients.email,
        "No-show detected",
        message,
        this.noShowAlertHtml(payload),
      ),
    ]);
  }

  startDailySummaryScheduler() {
    if (!this.dailySummaryConfig.enabled || !this.conversationManager) return;

    if (this.summaryTimer) clearInterval(this.summaryTimer);

    this.summaryTimer = setInterval(() => {
      this.handleScheduledSummary().catch((error) => {
        console.error("[alerts] daily scheduler error:", error.message);
      });
    }, 60000);

    this.handleScheduledSummary();
  }

  async handleScheduledSummary() {
    if (!this.shouldSendDailySummaryNow()) return;

    const dateLabel = this.getDateLabel(Date.now(), this.timeZone);
    if (this.summarySentDate === dateLabel) return;

    // Set eagerly as idempotency key before sending
    this.summarySentDate = dateLabel;
    try {
      const summary = await this.buildDailySummary(dateLabel);
      const subject = `Daily setter summary - ${dateLabel}`;
      const text = this.formatDailySummaryText(summary);
      const html = this.dailySummaryHtml(summary);

      await this.sendEmailAlerts(this.dailySummaryConfig.recipients || [], subject, text, html);
    } catch (error) {
      // Reset to allow retry on failure
      this.summarySentDate = null;
      throw error;
    }
  }

  shouldSendDailySummaryNow() {
    const scheduleTime = (this.dailySummaryConfig.time || "19:00").split(":");
    const targetHour = Number(scheduleTime[0] || 19);
    const targetMinute = Number(scheduleTime[1] || 0);

    const now = this.getZonedNow(this.timeZone);
    const nowMinutes = now.hour * 60 + now.minute;
    const targetMinutes = targetHour * 60 + targetMinute;
    return Math.abs(nowMinutes - targetMinutes) <= 1;
  }

  startWeeklySummaryScheduler() {
    if (!this.weeklySummaryConfig.enabled) return;

    if (this.weeklyTimer) clearInterval(this.weeklyTimer);
    this.weeklyTimer = setInterval(() => {
      this.handleWeeklySummary().catch((error) => {
        console.error("[alerts] weekly scheduler error:", error.message);
      });
    }, 60000);
  }

  async handleWeeklySummary() {
    if (this.weeklyDispatchInProgress) return;

    const now = this.getZonedNow(this.timeZone);
    const scheduledDay = (this.weeklySummaryConfig.day || "monday").toLowerCase();
    const currentDay = now.weekday.toLowerCase();
    if (currentDay !== scheduledDay) return;

    const [targetHour, targetMinute] = (this.weeklySummaryConfig.time || "09:00")
      .split(":")
      .map((v) => Number(v));
    const nowMinutes = now.hour * 60 + now.minute;
    const targetMinutes = targetHour * 60 + targetMinute;
    if (Math.abs(nowMinutes - targetMinutes) > 1) return;

    const weekLabel = `${now.year}-${String(now.week).padStart(2, "0")}`;
    if (this.weeklySentLabel === weekLabel) return;

    this.weeklyDispatchInProgress = true;
    try {
      const end = new Date();
      const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
      const summary = await this.buildWeeklySummary(start, end);
      const text = this.formatWeeklySummaryText(summary);
      const html = this.weeklySummaryHtml(summary);
      await this.sendEmailAlerts(
        this.weeklySummaryConfig.recipients || [],
        "Weekly setter summary",
        text,
        html,
      );
      this.weeklySentLabel = weekLabel;
    } finally {
      this.weeklyDispatchInProgress = false;
    }
  }

  async buildDailySummary(dateLabel) {
    const allConversations = await this.conversationManager.getConversationsForDate(
      dateLabel,
      this.timeZone,
    );

    const breakdown = { hot: 0, warm: 0, cold: 0, unknown: 0 };
    let responseTimeTotal = 0;
    let leadsWithResponseTime = 0;

    for (const conversation of allConversations) {
      const score = String(conversation.score?.score || "unknown").toLowerCase();
      if (breakdown[score] === undefined) breakdown.unknown += 1;
      else breakdown[score] += 1;

      const responseTime =
        conversation.firstResponseAt && conversation.createdAt
          ? (conversation.firstResponseAt - conversation.createdAt) / 1000
          : null;

      if (Number.isFinite(responseTime) && responseTime > 0) {
        responseTimeTotal += responseTime;
        leadsWithResponseTime += 1;
      }
    }

    const avgResponseTime =
      leadsWithResponseTime === 0 ? 0 : Math.round(responseTimeTotal / leadsWithResponseTime);

    const extraMetrics = await this.fetchSetterMetricsForDate(dateLabel);

    const hotLeads = breakdown.hot || 0;
    const bookingRate = hotLeads > 0 ? Number((extraMetrics.appointmentsBooked / hotLeads).toFixed(2)) : 0;

    return {
      dateLabel,
      total: allConversations.length,
      breakdown,
      avgResponseTimeSeconds: avgResponseTime,
      appointmentsBooked: extraMetrics.appointmentsBooked,
      appointmentsCompleted: extraMetrics.appointmentsCompleted,
      noShows: extraMetrics.noShows,
      remindersSent: extraMetrics.remindersSent,
      nurtureMessagesSent: extraMetrics.nurtureMessagesSent,
      bookingRate,
      topSources: this.getTopSources(allConversations),
    };
  }

  async buildWeeklySummary(startDate, endDate) {
    const summary = {
      startDate: new Date(startDate).toISOString(),
      endDate: new Date(endDate).toISOString(),
      totalLeads: 0,
      scoreDistribution: { hot: 0, warm: 0, cold: 0 },
      appointmentsBooked: 0,
      appointmentsCompleted: 0,
      noShows: 0,
      nurtureStarted: 0,
      nurtureCompleted: 0,
      averageResponseTimeSeconds: 0,
    };

    try {
      const supabase = getSupabase();

      const [leadsRes, appointmentsRes, nurtureRes] = await Promise.all([
        supabase
          .from("leads")
          .select("score, created_at")
          .eq("tenant_id", this.tenantId)
          .gte("created_at", summary.startDate)
          .lte("created_at", summary.endDate),
        supabase
          .from("appointments")
          .select("status, created_at")
          .eq("tenant_id", this.tenantId)
          .gte("created_at", summary.startDate)
          .lte("created_at", summary.endDate),
        supabase
          .from("nurture_entries")
          .select("status, created_at")
          .eq("tenant_id", this.tenantId)
          .gte("created_at", summary.startDate)
          .lte("created_at", summary.endDate),
      ]);

      const leads = leadsRes.data || [];
      summary.totalLeads = leads.length;
      for (const lead of leads) {
        const key = String(lead.score || "").toLowerCase();
        if (summary.scoreDistribution[key] !== undefined) {
          summary.scoreDistribution[key] += 1;
        }
      }

      const appointments = appointmentsRes.data || [];
      summary.appointmentsBooked = appointments.length;
      summary.appointmentsCompleted = appointments.filter((a) => a.status === "completed").length;
      summary.noShows = appointments.filter((a) => a.status === "no_show").length;

      const nurtureEntries = nurtureRes.data || [];
      summary.nurtureStarted = nurtureEntries.length;
      summary.nurtureCompleted = nurtureEntries.filter((n) => n.status === "completed").length;
    } catch (error) {
      // Keep defaults when Supabase is unavailable.
    }

    return summary;
  }

  async fetchSetterMetricsForDate(dateLabel) {
    const metrics = {
      appointmentsBooked: 0,
      appointmentsCompleted: 0,
      noShows: 0,
      remindersSent: 0,
      nurtureMessagesSent: 0,
    };

    try {
      const supabase = getSupabase();
      const start = `${dateLabel}T00:00:00.000Z`;
      const end = `${dateLabel}T23:59:59.999Z`;

      const [appointmentsRes, nurtureRes] = await Promise.all([
        supabase
          .from("appointments")
          .select(
            "status, reminder_24h_sent, reminder_1h_sent, reminder_15min_sent, created_at",
          )
          .eq("tenant_id", this.tenantId)
          .gte("created_at", start)
          .lte("created_at", end),
        supabase
          .from("nurture_entries")
          .select("current_step, created_at")
          .eq("tenant_id", this.tenantId)
          .gte("created_at", start)
          .lte("created_at", end),
      ]);

      const appointments = appointmentsRes.data || [];
      metrics.appointmentsBooked = appointments.length;
      metrics.appointmentsCompleted = appointments.filter((a) => a.status === "completed").length;
      metrics.noShows = appointments.filter((a) => a.status === "no_show").length;
      metrics.remindersSent = appointments.reduce((acc, row) => {
        return (
          acc +
          Number(Boolean(row.reminder_24h_sent)) +
          Number(Boolean(row.reminder_1h_sent)) +
          Number(Boolean(row.reminder_15min_sent))
        );
      }, 0);

      const nurtureEntries = nurtureRes.data || [];
      metrics.nurtureMessagesSent = nurtureEntries.reduce(
        (acc, row) => acc + Number(row.current_step || 0),
        0,
      );
    } catch (error) {
      // Supabase can be unavailable in tests/local setups.
    }

    return metrics;
  }

  getTopSources(conversations = []) {
    const sourceMap = new Map();

    for (const conversation of conversations) {
      const source = conversation.leadData?.source || "unknown";
      const current = sourceMap.get(source) || { source, count: 0, booked: 0, hot: 0 };
      current.count += 1;
      if (String(conversation.score?.score || "").toLowerCase() === "hot") {
        current.hot += 1;
        if (conversation.appointmentId) current.booked += 1;
      }
      sourceMap.set(source, current);
    }

    return Array.from(sourceMap.values())
      .map((entry) => ({
        source: entry.source,
        count: entry.count,
        bookingRate: entry.hot > 0 ? Number((entry.booked / entry.hot).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }

  async stopDailySummaryScheduler() {
    if (this.summaryTimer) {
      clearInterval(this.summaryTimer);
      this.summaryTimer = null;
    }
  }

  async stopWeeklySummaryScheduler() {
    if (this.weeklyTimer) {
      clearInterval(this.weeklyTimer);
      this.weeklyTimer = null;
    }
  }

  async sendWhatsAppAlerts(recipients, message) {
    const configuredRecipients = this.normalizeRecipientList(recipients);
    if (!this.whatsappClient?.sendText) return;

    for (const phone of configuredRecipients) {
      try {
        await this.whatsappClient.sendText(phone, message);
      } catch (error) {
        console.error("[alerts] WhatsApp alert failed:", error.message);
      }
    }
  }

  async sendEmailAlerts(recipients, subject, message, html = null) {
    const normalized = this.normalizeRecipientList(recipients);
    if (!this.transporter || normalized.length === 0) return false;

    const from = this.config.notifications?.email?.from || process.env.SMTP_FROM;
    try {
      await this.transporter.sendMail({
        from,
        to: normalized.join(","),
        subject,
        text: message,
        html: html || undefined,
      });
      return true;
    } catch (error) {
      console.error("[alerts] Email send failed:", error.message);
      return false;
    }
  }

  buildHotLeadMessage(payload) {
    return [
      `HOT lead: ${(payload.score?.score || "hot").toUpperCase()}`,
      `Name: ${payload.leadName || "Lead"}`,
      `Phone: ${payload.phone || "n/a"}`,
      `Source: ${payload.source || "unknown"}`,
      `Summary: ${payload.summary || "n/a"}`,
      `Booking link: ${payload.bookingLink || "n/a"}`,
    ].join("\n");
  }

  buildBookingAlertMessage(payload) {
    return [
      `New appointment booked`,
      `Lead: ${payload.leadName || "Lead"} (${payload.phone || "n/a"})`,
      `When: ${payload.appointmentAt || "n/a"}`,
      `Meeting link: ${payload.meetingLink || "n/a"}`,
      `Source: ${payload.source || "unknown"}`,
    ].join("\n");
  }

  buildNoShowAlertMessage(payload) {
    return [
      `No-show detected`,
      `Lead: ${payload.leadName || "Lead"} (${payload.phone || "n/a"})`,
      `Appointment: ${payload.appointmentAt || "n/a"}`,
      `Re-engagement: ${payload.reengagementStatus || "started"}`,
    ].join("\n");
  }

  formatDailySummaryText(summary) {
    return [
      `Daily setter summary (${summary.dateLabel})`,
      `Total leads: ${summary.total}`,
      `HOT: ${summary.breakdown.hot} | WARM: ${summary.breakdown.warm} | COLD: ${summary.breakdown.cold}`,
      `Appointments booked: ${summary.appointmentsBooked}`,
      `Appointments completed: ${summary.appointmentsCompleted}`,
      `No-shows: ${summary.noShows}`,
      `Reminders sent: ${summary.remindersSent}`,
      `Nurture messages sent: ${summary.nurtureMessagesSent}`,
      `Booking rate (HOT): ${summary.bookingRate}`,
      `Avg first response: ${summary.avgResponseTimeSeconds}s`,
    ].join("\n");
  }

  formatWeeklySummaryText(summary) {
    return [
      `Weekly setter summary`,
      `Range: ${summary.startDate} -> ${summary.endDate}`,
      `Total leads: ${summary.totalLeads}`,
      `Hot/Warm/Cold: ${summary.scoreDistribution.hot}/${summary.scoreDistribution.warm}/${summary.scoreDistribution.cold}`,
      `Booked: ${summary.appointmentsBooked}`,
      `Completed: ${summary.appointmentsCompleted}`,
      `No-shows: ${summary.noShows}`,
      `Nurture started/completed: ${summary.nurtureStarted}/${summary.nurtureCompleted}`,
    ].join("\n");
  }

  hotLeadHtml(payload) {
    return this.buildTemplate("#bf1d1d", "Hot Lead", this.buildHotLeadMessage(payload));
  }

  bookingAlertHtml(payload) {
    return this.buildTemplate("#0f7f41", "New Booking", this.buildBookingAlertMessage(payload));
  }

  noShowAlertHtml(payload) {
    return this.buildTemplate("#b36b00", "No-show", this.buildNoShowAlertMessage(payload));
  }

  dailySummaryHtml(summary) {
    return this.buildTemplate("#1e3a8a", "Daily Summary", this.formatDailySummaryText(summary));
  }

  weeklySummaryHtml(summary) {
    return this.buildTemplate("#3f3f46", "Weekly Summary", this.formatWeeklySummaryText(summary));
  }

  escapeHtml(text) {
    return String(text || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  buildTemplate(accent, title, bodyText) {
    const safeTitle = this.escapeHtml(title);
    const safeBody = this.escapeHtml(bodyText).replace(/\n/g, "<br>");
    return `
      <div style="font-family:Arial,sans-serif;background:#f7f8fa;padding:20px;color:#111;">
        <div style="max-width:640px;margin:0 auto;background:#fff;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
          <div style="background:${accent};color:#fff;padding:14px 18px;font-size:18px;font-weight:700;">${safeTitle}</div>
          <div style="padding:18px;line-height:1.5;font-size:14px;">${safeBody}</div>
        </div>
      </div>
    `;
  }

  normalizeRecipientConfig(recipients = []) {
    if (Array.isArray(recipients)) {
      if (recipients.length > 0 && typeof recipients[0] === "object") {
        return recipients.reduce(
          (acc, recipient) => {
            if (recipient.type === "whatsapp" && recipient.phone) acc.whatsapp.push(recipient.phone);
            if (recipient.type === "email" && recipient.address) acc.email.push(recipient.address);
            return acc;
          },
          { whatsapp: [], email: [] },
        );
      }

      return { whatsapp: recipients, email: [] };
    }

    return {
      whatsapp: this.normalizeRecipientList(
        recipients.whatsapp || recipients.phone_numbers || [],
      ),
      email: this.normalizeRecipientList(recipients.email || recipients.emails || []),
    };
  }

  normalizeRecipientList(value) {
    if (!value) return [];
    if (Array.isArray(value)) return value;
    return typeof value === "string"
      ? value
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
      : [];
  }

  getZonedNow(timeZone = "UTC") {
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      weekday: "long",
      hour12: false,
    });

    const parts = formatter.formatToParts(new Date()).reduce((acc, part) => {
      acc[part.type] = part.value;
      return acc;
    }, {});

    // ISO 8601 week number (Thursday-based)
    const today = new Date(
      `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`,
    );
    const thursday = new Date(today);
    thursday.setUTCDate(thursday.getUTCDate() + 3 - ((thursday.getUTCDay() + 6) % 7));
    const jan4 = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 4));
    const week = 1 + Math.round(((thursday - jan4) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);

    return {
      year: Number(parts.year),
      month: Number(parts.month),
      day: Number(parts.day),
      hour: Number(parts.hour),
      minute: Number(parts.minute),
      second: Number(parts.second),
      weekday: parts.weekday,
      week,
    };
  }

  getDateLabel(timestampMs, timeZone = "UTC") {
    return new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone,
    }).format(new Date(timestampMs));
  }
}

module.exports = AlertsService;
