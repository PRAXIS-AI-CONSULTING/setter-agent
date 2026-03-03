const Redis = require("ioredis");
const { getSupabase } = require("../lib/supabase");
const { CONVERSATION_STATES } = require("./conversation-state");

class NurtureEngine {
  constructor({
    redisUrl,
    tenantId,
    supabase,
    messagingClient,
    conversationManager,
    qualificationEngine,
    nurtureConfig,
    companyConfig,
  } = {}) {
    this.redis = new Redis(redisUrl || process.env.REDIS_URL);
    this.tenantId = tenantId || "default";
    this.supabase = supabase;
    this.messagingClient = messagingClient;
    this.conversationManager = conversationManager;
    this.qualificationEngine = qualificationEngine;
    this.nurtureConfig = nurtureConfig || {};
    this.companyConfig = companyConfig || {};
    this.key = `stl:${this.tenantId}:nurture`;
    this.pollIntervalMs = Number(
      process.env.NURTURE_POLL_INTERVAL_MS ||
        this.nurtureConfig.poll_interval_ms ||
        300000,
    );
    this.batchSize = Number(
      process.env.NURTURE_BATCH_SIZE ||
        this.nurtureConfig.batch_size ||
        50,
    );
    this.timer = null;
  }

  async startSequence(phone, sequenceType, conversationId) {
    const sequence = this.nurtureConfig.sequences?.[sequenceType] || [];
    if (!sequence.length) return null;

    const leadPhone = String(phone || "");
    const totalSteps = sequence.length;
    const now = Date.now();
    const firstStep = sequence[0];
    const nextSendAt = new Date(now + Number(firstStep.delay_hours || 0) * 60 * 60 * 1000);

    const entryPayload = {
      tenant_id: this.tenantId,
      lead_phone: leadPhone,
      conversation_id: conversationId || null,
      sequence_type: sequenceType,
      current_step: 0,
      total_steps: totalSteps,
      next_send_at: nextSendAt.toISOString(),
      status: "active",
    };

    const entryId = await this.persistEntry(entryPayload);
    const queuePayload = {
      nurtureEntryId: entryId,
      phone: leadPhone,
      tenantId: this.tenantId,
      sequenceType,
      currentStep: 0,
      conversationId,
    };

    await this.redis.zadd(this.key, nextSendAt.getTime(), JSON.stringify(queuePayload));
    return entryId;
  }

  async cancelSequence(phone) {
    const normalized = String(phone || "");

    try {
      const supabase = this.supabase || getSupabase();
      await supabase
        .from("nurture_entries")
        .update({ status: "cancelled" })
        .eq("tenant_id", this.tenantId)
        .eq("lead_phone", normalized)
        .eq("status", "active");
    } catch (error) {
      // Supabase can be unavailable in tests/local setups.
    }

    const members = await this.redis.zrange(this.key, 0, -1);
    const toRemove = members.filter((member) => {
      try {
        const parsed = JSON.parse(member);
        return parsed.phone === normalized;
      } catch {
        return false;
      }
    });

    if (toRemove.length) {
      await this.redis.zrem(this.key, ...toRemove);
    }

    return toRemove.length;
  }

  startPolling() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.pollAndSend().catch((error) => {
        console.error("[nurture-engine] poll error:", error.message);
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
    const due = await this.redis.zrangebyscore(this.key, "-inf", Date.now(), "LIMIT", 0, this.batchSize);

    for (const member of due) {
      let queuePayload;
      try {
        queuePayload = JSON.parse(member);
      } catch {
        await this.redis.zrem(this.key, member);
        continue;
      }

      const entry = await this.fetchEntry(queuePayload.nurtureEntryId);
      if (!entry || entry.status !== "active") {
        await this.redis.zrem(this.key, member);
        continue;
      }

      const sequence = this.nurtureConfig.sequences?.[entry.sequence_type] || [];
      const step = sequence[entry.current_step];
      if (!step) {
        await this.completeSequence(entry.id);
        await this.redis.zrem(this.key, member);
        continue;
      }

      const conversation = this.conversationManager
        ? await this.conversationManager.getConversation(entry.lead_phone)
        : null;
      const message = this.compileTemplate(step.message, {
        name: conversation?.leadData?.name || "there",
        company_name: this.companyConfig.name || "our team",
      });

      const sent = await this.sendMessage(entry.lead_phone, message);
      if (!sent) continue;

      const nextStep = entry.current_step + 1;
      const isComplete = nextStep >= entry.total_steps;

      if (isComplete) {
        await this.completeSequence(entry.id);
        await this.redis.zrem(this.key, member);

        if (this.nurtureConfig.requalify_after_sequence) {
          await this.attemptRequalification(entry.lead_phone);
        }
      } else {
        const nextConfig = sequence[nextStep];
        const nextSendAt = new Date(
          Date.now() + Number(nextConfig.delay_hours || 0) * 60 * 60 * 1000,
        );

        await this.updateEntryStep(entry.id, nextStep, nextSendAt);
        const pipeline = this.redis.multi();
        pipeline.zrem(this.key, member);
        pipeline.zadd(
          this.key,
          nextSendAt.getTime(),
          JSON.stringify({ ...queuePayload, currentStep: nextStep }),
        );
        await pipeline.exec();
      }
    }
  }

  async attemptRequalification(phone) {
    if (!this.conversationManager) return;

    try {
      await this.conversationManager.updateState(phone, CONVERSATION_STATES.QUALIFYING);
      await this.sendMessage(
        phone,
        "Hey! Just checking back in - would now be a better time to revisit your goals?",
      );
    } catch (error) {
      console.warn("[nurture-engine] requalification failed:", error.message);
    }
  }

  async getActiveCount() {
    try {
      const supabase = this.supabase || getSupabase();
      const { count } = await supabase
        .from("nurture_entries")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", this.tenantId)
        .eq("status", "active");
      return count || 0;
    } catch {
      return 0;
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
      console.error("[nurture-engine] send error:", error.message);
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

  async persistEntry(entryPayload) {
    try {
      const supabase = this.supabase || getSupabase();
      const { data, error } = await supabase
        .from("nurture_entries")
        .insert(entryPayload)
        .select("id")
        .single();
      if (!error && data?.id) return data.id;
    } catch (error) {
      // Supabase can be unavailable in tests/local setups.
    }

    return `nurture_${Date.now()}`;
  }

  async fetchEntry(entryId) {
    try {
      const supabase = this.supabase || getSupabase();
      const { data } = await supabase
        .from("nurture_entries")
        .select("*")
        .eq("id", entryId)
        .single();
      return data || null;
    } catch {
      return null;
    }
  }

  async completeSequence(entryId) {
    try {
      const supabase = this.supabase || getSupabase();
      await supabase
        .from("nurture_entries")
        .update({ status: "completed", next_send_at: null })
        .eq("id", entryId);
    } catch (error) {
      // Supabase can be unavailable in tests/local setups.
    }
  }

  async updateEntryStep(entryId, step, nextSendAt) {
    try {
      const supabase = this.supabase || getSupabase();
      await supabase
        .from("nurture_entries")
        .update({ current_step: step, next_send_at: nextSendAt.toISOString() })
        .eq("id", entryId);
    } catch (error) {
      // Supabase can be unavailable in tests/local setups.
    }
  }

  async close() {
    this.stopPolling();
    await this.redis.quit();
  }
}

module.exports = NurtureEngine;
