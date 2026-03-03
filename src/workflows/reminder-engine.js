const Redis = require("ioredis");
const { getSupabase } = require("../lib/supabase");

const REMINDER_OFFSET_MS = {
  "24h": 24 * 60 * 60 * 1000,
  "1h": 60 * 60 * 1000,
  "15min": 15 * 60 * 1000,
};

class ReminderEngine {
  constructor({
    redisUrl,
    tenantId,
    supabase,
    messagingClient,
    reminderConfig,
    companyConfig,
  } = {}) {
    this.redis = new Redis(redisUrl || process.env.REDIS_URL);
    this.tenantId = tenantId || "default";
    this.supabase = supabase;
    this.messagingClient = messagingClient;
    this.reminderConfig = reminderConfig || {};
    this.companyConfig = companyConfig || {};
    this.key = `stl:${this.tenantId}:reminders`;
    this.pollIntervalMs = Number(
      process.env.REMINDER_POLL_INTERVAL_MS ||
        this.reminderConfig.poll_interval_ms ||
        60000,
    );
    this.timer = null;
  }

  async scheduleReminders(appointmentId, scheduledAt, phone, tenant = {}) {
    if (!this.reminderConfig.enabled) return [];

    const schedule = this.reminderConfig.schedule || ["24h", "1h", "15min"];
    const templates = this.reminderConfig.templates || {};
    const appointmentTs = new Date(scheduledAt).getTime();
    const now = Date.now();
    const entries = [];

    for (const type of schedule) {
      const offset = REMINDER_OFFSET_MS[type];
      if (!offset) continue;

      const sendAt = appointmentTs - offset;
      if (sendAt <= now) continue;

      const payload = {
        appointmentId,
        phone,
        tenantId: this.tenantId,
        reminderType: type,
        messageTemplate: templates[type] || "Reminder: your appointment is coming up.",
        scheduledAt,
        meetingLink: tenant.meetingLink || tenant.config?.booking?.meeting_link || "",
        companyName: this.companyConfig.name,
        ownerName: this.companyConfig.owner_name,
      };

      await this.redis.zadd(this.key, sendAt, JSON.stringify(payload));
      entries.push(payload);
    }

    return entries;
  }

  async cancelReminders(appointmentId) {
    if (!appointmentId) return 0;

    const entries = await this.redis.zrange(this.key, 0, -1);
    const members = entries.filter((entry) => {
      try {
        const parsed = JSON.parse(entry);
        return parsed.appointmentId === appointmentId;
      } catch {
        return false;
      }
    });

    if (!members.length) return 0;
    await this.redis.zrem(this.key, ...members);
    return members.length;
  }

  startPolling() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.pollAndSend().catch((error) => {
        console.error("[reminder-engine] poll error:", error.message);
      });
    }, this.pollIntervalMs);
  }

  stopPolling() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async pollAndSend() {
    const now = Date.now();
    const due = await this.redis.zrangebyscore(this.key, "-inf", now, "LIMIT", 0, 50);

    for (const member of due) {
      // Atomic claim: remove before processing
      const removed = await this.redis.zrem(this.key, member);
      if (!removed) continue; // Another poller claimed it

      let payload;
      try {
        payload = JSON.parse(member);
      } catch {
        continue;
      }

      const retryCount = Number(payload._retryCount || 0);

      const message = this.compileTemplate(payload.messageTemplate, {
        company_name: payload.companyName || this.companyConfig.name,
        owner_name: payload.ownerName || this.companyConfig.owner_name,
        meeting_link: payload.meetingLink || "",
        time: this.formatTime(payload.scheduledAt),
      });

      const sent = await this.sendMessage(payload.phone, message);
      if (!sent) {
        if (retryCount < 3) {
          const retryPayload = { ...payload, _retryCount: retryCount + 1 };
          const retryDelay = 60000 * (retryCount + 1);
          await this.redis.zadd(this.key, now + retryDelay, JSON.stringify(retryPayload));
        } else {
          console.error(`[reminder-engine] Dropping reminder after ${retryCount} retries:`, payload.appointmentId, payload.reminderType);
        }
        continue;
      }

      await this.markReminderSent(payload.appointmentId, payload.reminderType);
    }
  }

  async markReminderSent(appointmentId, reminderType) {
    if (!appointmentId) return;

    const columnMap = {
      "24h": "reminder_24h_sent",
      "1h": "reminder_1h_sent",
      "15min": "reminder_15min_sent",
    };
    const column = columnMap[reminderType];
    if (!column) return;

    try {
      const supabase = this.supabase || getSupabase();
      await supabase
        .from("appointments")
        .update({ [column]: true })
        .eq("id", appointmentId);
    } catch (error) {
      // Optional in tests/local.
    }
  }

  async sendMessage(phone, message) {
    if (!this.messagingClient) return false;

    try {
      if (typeof this.messagingClient.sendText === "function") {
        await this.messagingClient.sendText(phone, message);
        return true;
      }
      if (typeof this.messagingClient.sendSMS === "function") {
        await this.messagingClient.sendSMS(phone, message);
        return true;
      }
      return false;
    } catch (error) {
      console.error("[reminder-engine] send failure:", error.message);
      return false;
    }
  }

  compileTemplate(template, vars = {}) {
    let output = template || "";
    for (const [key, value] of Object.entries(vars)) {
      output = output.replaceAll(`{{${key}}}`, value || "");
    }
    return output;
  }

  formatTime(isoString) {
    if (!isoString) return "";
    return new Date(isoString).toLocaleString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: this.companyConfig.timezone || "UTC",
    });
  }

  async getPendingCount() {
    return this.redis.zcard(this.key);
  }

  async close() {
    this.stopPolling();
    await this.redis.quit();
  }
}

module.exports = ReminderEngine;
