/**
 * Conversation State Manager
 * Manages conversation state using Redis for persistence.
 */

const Redis = require("ioredis");
const { getSupabase } = require("../lib/supabase");

const MAX_MESSAGES = 50;
const OPTIMISTIC_LOCK_RETRIES = 3;

const STATES = {
  INIT: "init",
  QUALIFYING: "qualifying",
  SCORING: "scoring",
  BOOKING: "booking",
  REMINDER: "reminder",
  RESCHEDULED: "rescheduled",
  NURTURE: "nurture",
  PARKED: "parked",
  COMPLETE: "complete",
  ABANDONED: "abandoned",
};

const VALID_TRANSITIONS = {
  [STATES.INIT]: [STATES.QUALIFYING],
  [STATES.QUALIFYING]: [STATES.SCORING, STATES.ABANDONED],
  [STATES.SCORING]: [STATES.BOOKING, STATES.NURTURE, STATES.PARKED],
  [STATES.BOOKING]: [STATES.REMINDER, STATES.COMPLETE, STATES.ABANDONED],
  [STATES.REMINDER]: [STATES.COMPLETE, STATES.RESCHEDULED, STATES.ABANDONED],
  [STATES.RESCHEDULED]: [STATES.REMINDER, STATES.NURTURE, STATES.ABANDONED],
  [STATES.NURTURE]: [STATES.QUALIFYING, STATES.PARKED, STATES.ABANDONED],
  [STATES.PARKED]: [STATES.QUALIFYING, STATES.ABANDONED],
  [STATES.COMPLETE]: [],
  [STATES.ABANDONED]: [STATES.QUALIFYING],
};

class ConversationManager {
  constructor(config = {}) {
    this.redis = new Redis(config.redisUrl || process.env.REDIS_URL);
    this.tenantId = config.tenantId || "default";
    const basePrefix = config.prefix || "stl:";
    this.prefix = `${basePrefix}${this.tenantId}:conv:`;
    this.ttl = config.ttl || 60 * 60 * 24 * 7;
    this.timeoutMinutes =
      config.timeoutMinutes ||
      config.qualification?.inactivity_timeout_minutes ||
      Number(process.env.CONVERSATION_TIMEOUT_MINUTES) ||
      30;
    this.timeZone = config.timeZone || config.company?.timezone || "UTC";
    this.strictTransitions = config.strictTransitions === true;
    this.dailyIndexPrefix = `${this.prefix}index:date:`;
  }

  async createConversation(leadPhone, leadData = {}) {
    const conversationId = this.generateId();
    const now = Date.now();
    const normalizedPhone = this.normalizePhone(leadPhone);

    const conversation = {
      id: conversationId,
      leadPhone: normalizedPhone,
      state: STATES.INIT,
      leadData,
      qualificationData: {},
      messages: [],
      currentQuestionIndex: 0,
      score: null,
      appointmentId: null,
      appointmentAt: null,
      meetingLink: null,
      remindersSent: [],
      nurtureSequenceId: null,
      pendingSlots: null,
      version: 1,
      createdAt: now,
      createdDateLabel: this.getDateLabel(now, this.timeZone),
      updatedAt: now,
      firstResponseAt: null,
      completedAt: null,
    };

    await this.save(normalizedPhone, conversation);
    return conversation;
  }

  async getConversation(leadPhone) {
    const key = this.prefix + this.normalizePhone(leadPhone);
    const data = await this.redis.get(key);
    if (!data) return null;

    let conversation;
    try {
      conversation = JSON.parse(data);
    } catch (err) {
      console.warn(
        "[ConversationManager] Corrupted conversation data, removing key:",
        err.message,
      );
      await this.redis.del(key);
      return null;
    }

    if (this.isTimedOut(conversation)) {
      conversation.state = STATES.ABANDONED;
      await this.save(leadPhone, conversation);
    }

    return conversation;
  }

  async getOrCreate(leadPhone, leadData = {}) {
    let conversation = await this.getConversation(leadPhone);

    if (!conversation || conversation.state === STATES.COMPLETE) {
      conversation = await this.createConversation(leadPhone, leadData);
    }

    return conversation;
  }

  async getAllConversations() {
    const conversations = [];
    let cursor = "0";

    do {
      const scanResult = await this.redis.scan(
        cursor,
        "MATCH",
        `${this.prefix}*`,
        "COUNT",
        100,
      );

      cursor = scanResult[0];
      const keys = scanResult[1];
      if (!keys.length) continue;

      const convKeys = keys.filter(
        (key) => !key.startsWith(this.dailyIndexPrefix),
      );
      if (!convKeys.length) continue;

      const values = await Promise.all(
        convKeys.map(async (key) => {
          try {
            return await this.redis.get(key);
          } catch (error) {
            console.warn(
              "[ConversationManager] Skipping non-string Redis key:",
              key,
              error.message,
            );
            return null;
          }
        }),
      );
      for (const value of values) {
        if (!value) continue;
        try {
          conversations.push(JSON.parse(value));
        } catch (error) {
          console.warn("Could not parse conversation payload", error.message);
        }
      }
    } while (cursor !== "0");

    return conversations;
  }

  async getConversationsForDate(dateLabel, timeZone = "UTC") {
    if (timeZone === this.timeZone) {
      const indexedPhones = await this.redis.smembers(
        `${this.dailyIndexPrefix}${dateLabel}`,
      );
      if (!indexedPhones.length) return [];

      const keys = indexedPhones.map(
        (phone) => `${this.prefix}${this.normalizePhone(phone)}`,
      );
      const values = await this.redis.mget(keys);
      return values
        .filter(Boolean)
        .map((value) => {
          try {
            return JSON.parse(value);
          } catch (error) {
            return null;
          }
        })
        .filter(Boolean);
    }

    const conversations = await this.getAllConversations();
    return conversations.filter((conversation) => {
      if (!conversation?.createdAt) return false;
      return this.getDateLabel(conversation.createdAt, timeZone) === dateLabel;
    });
  }

  getDateLabel(timestampMs, timeZone = "UTC") {
    return new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone,
    }).format(new Date(timestampMs));
  }

  canTransition(fromState, toState) {
    if (!fromState || !toState) return false;
    if (fromState === toState) return true;
    const allowed = VALID_TRANSITIONS[fromState] || [];
    return allowed.includes(toState);
  }

  async updateState(leadPhone, newState) {
    const conversation = await this.getConversation(leadPhone);
    if (!conversation) throw new Error("Conversation not found");

    if (
      this.strictTransitions &&
      !this.canTransition(conversation.state, newState)
    ) {
      throw new Error(
        `Invalid transition: ${conversation.state} -> ${newState}`,
      );
    }

    conversation.state = newState;
    conversation.updatedAt = Date.now();

    if (newState === STATES.COMPLETE) {
      conversation.completedAt = Date.now();
    }

    await this.save(leadPhone, conversation);

    if (newState === STATES.COMPLETE || newState === STATES.ABANDONED) {
      this.retryAsync(() => this.archiveToSupabase(conversation), "archive conversation");
      this.retryAsync(() => this.archiveLeadToSupabase(conversation), "archive lead");
    }

    return conversation;
  }

  async updateField(leadPhone, field, value) {
    const conversation = await this.getConversation(leadPhone);
    if (!conversation) throw new Error("Conversation not found");

    conversation[field] = value;
    conversation.updatedAt = Date.now();
    await this.save(leadPhone, conversation);
    return conversation;
  }

  async addMessage(leadPhone, role, content) {
    const conversation = await this.getConversation(leadPhone);
    if (!conversation) throw new Error("Conversation not found");

    const message = {
      role,
      content,
      timestamp: Date.now(),
    };

    conversation.messages.push(message);
    if (conversation.messages.length > MAX_MESSAGES) {
      conversation.messages = conversation.messages.slice(-MAX_MESSAGES);
    }
    conversation.updatedAt = Date.now();

    if (role === "assistant" && !conversation.firstResponseAt) {
      conversation.firstResponseAt = Date.now();
    }

    await this.save(leadPhone, conversation);
    return conversation;
  }

  async updateQualificationData(leadPhone, field, value) {
    const conversation = await this.getConversation(leadPhone);
    if (!conversation) throw new Error("Conversation not found");

    conversation.qualificationData[field] = value;
    conversation.updatedAt = Date.now();

    await this.save(leadPhone, conversation);
    return conversation;
  }

  async setScore(leadPhone, scoreResult) {
    const conversation = await this.getConversation(leadPhone);
    if (!conversation) throw new Error("Conversation not found");

    conversation.score = scoreResult;
    conversation.state = STATES.SCORING;
    conversation.updatedAt = Date.now();

    await this.save(leadPhone, conversation);
    return conversation;
  }

  async advanceQuestion(leadPhone) {
    const conversation = await this.getConversation(leadPhone);
    if (!conversation) throw new Error("Conversation not found");

    conversation.currentQuestionIndex += 1;
    conversation.updatedAt = Date.now();

    await this.save(leadPhone, conversation);
    return conversation;
  }

  async getMessageHistory(leadPhone) {
    const conversation = await this.getConversation(leadPhone);
    if (!conversation) return [];

    return conversation.messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));
  }

  async getFirstResponseTime(leadPhone) {
    const conversation = await this.getConversation(leadPhone);
    if (!conversation || !conversation.firstResponseAt) return null;

    return Math.round((conversation.firstResponseAt - conversation.createdAt) / 1000);
  }

  async save(leadPhone, conversation) {
    const normalizedPhone = this.normalizePhone(leadPhone);
    const key = this.prefix + normalizedPhone;
    const createdDateLabel =
      conversation.createdDateLabel ||
      this.getDateLabel(conversation.createdAt || Date.now(), this.timeZone);
    conversation.createdDateLabel = createdDateLabel;
    conversation.version = (conversation.version || 0) + 1;

    for (let attempt = 0; attempt < OPTIMISTIC_LOCK_RETRIES; attempt++) {
      try {
        await this.redis.watch(key);
        const existing = await this.redis.get(key);

        if (existing) {
          try {
            const parsed = JSON.parse(existing);
            if (parsed.version && parsed.version > conversation.version) {
              await this.redis.unwatch();
              conversation.version = parsed.version + 1;
            }
          } catch {
            // Corrupted data - overwrite is fine
          }
        }

        const pipeline = this.redis.multi();
        pipeline.setex(key, this.ttl, JSON.stringify(conversation));
        pipeline.sadd(`${this.dailyIndexPrefix}${createdDateLabel}`, normalizedPhone);
        pipeline.expire(`${this.dailyIndexPrefix}${createdDateLabel}`, this.ttl);
        const result = await pipeline.exec();

        if (result !== null) return;
        // EXEC returned null = WATCH conflict, retry
      } catch {
        // Connection error or similar, fall through to unconditional save
        break;
      }
    }

    // Fallback: unconditional save after retries exhausted
    const pipeline = this.redis.multi();
    pipeline.setex(key, this.ttl, JSON.stringify(conversation));
    pipeline.sadd(`${this.dailyIndexPrefix}${createdDateLabel}`, normalizedPhone);
    pipeline.expire(`${this.dailyIndexPrefix}${createdDateLabel}`, this.ttl);
    await pipeline.exec();
  }

  async delete(leadPhone) {
    const key = this.prefix + this.normalizePhone(leadPhone);
    await this.redis.del(key);
  }

  isTimedOut(conversation) {
    if (conversation.state === STATES.COMPLETE) return false;

    const timeoutMs = this.timeoutMinutes * 60 * 1000;
    return Date.now() - conversation.updatedAt > timeoutMs;
  }

  normalizePhone(phone) {
    return String(phone || "").replace(/\D/g, "");
  }

  generateId() {
    return `conv_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
  }

  async getMetrics(leadPhone) {
    const conversation = await this.getConversation(leadPhone);
    if (!conversation) return null;

    const now = Date.now();

    return {
      conversationId: conversation.id,
      state: conversation.state,
      messageCount: conversation.messages.length,
      questionsAnswered: conversation.currentQuestionIndex,
      score: conversation.score?.score,
      firstResponseTimeSeconds: conversation.firstResponseAt
        ? Math.round((conversation.firstResponseAt - conversation.createdAt) / 1000)
        : null,
      durationSeconds: conversation.completedAt
        ? Math.round((conversation.completedAt - conversation.createdAt) / 1000)
        : Math.round((now - conversation.createdAt) / 1000),
      isComplete: conversation.state === STATES.COMPLETE,
      isAbandoned: conversation.state === STATES.ABANDONED,
      appointmentAt: conversation.appointmentAt,
    };
  }

  async archiveToSupabase(conversation) {
    if (this.tenantId === "default") return;

    try {
      const supabase = getSupabase();
      const { error } = await supabase.from("conversations").upsert(
        {
          id: conversation.id,
          tenant_id: this.tenantId,
          lead_phone: conversation.leadPhone,
          state: conversation.state,
          lead_data: conversation.leadData || {},
          qualification_data: conversation.qualificationData || {},
          score: conversation.score || null,
          messages: conversation.messages || [],
          source: conversation.leadData?.source || null,
          first_response_at: conversation.firstResponseAt
            ? new Date(conversation.firstResponseAt).toISOString()
            : null,
          created_at: new Date(conversation.createdAt).toISOString(),
          completed_at: conversation.completedAt
            ? new Date(conversation.completedAt).toISOString()
            : null,
        },
        { onConflict: "id" },
      );

      if (error) {
        console.warn("[Archive] Failed to archive conversation:", error.message);
      }
    } catch (err) {
      if (err.message?.includes("Missing SUPABASE_URL")) return;
      console.warn("[Archive] Error:", err.message);
    }
  }

  async archiveLeadToSupabase(conversation) {
    if (this.tenantId === "default") return;

    try {
      const supabase = getSupabase();
      const payload = {
        tenant_id: this.tenantId,
        phone: conversation.leadPhone,
        name: conversation.leadData?.name || null,
        email: conversation.leadData?.email || null,
        source: conversation.leadData?.source || null,
        score: conversation.score?.score?.toUpperCase() || null,
        conversation_id: conversation.id,
      };

      const leadsQuery = supabase.from("leads");
      let writeResult;

      if (typeof leadsQuery.upsert === "function") {
        writeResult = await leadsQuery.upsert(payload, {
          onConflict: "tenant_id,phone",
        });
      } else {
        writeResult = await leadsQuery.insert(payload);
        const duplicateLead =
          writeResult?.error &&
          /duplicate key value|unique constraint/i.test(
            writeResult.error.message || "",
          );

        if (duplicateLead && typeof leadsQuery.update === "function") {
          const { tenant_id, phone, ...updatePayload } = payload;
          writeResult = await leadsQuery
            .update(updatePayload)
            .eq("tenant_id", tenant_id)
            .eq("phone", phone);
        }
      }

      const { error } = writeResult || {};
      if (error) {
        console.warn("[Archive] Failed to archive lead:", error.message);
      }
    } catch (err) {
      if (err.message?.includes("Missing SUPABASE_URL")) return;
      console.warn("[Archive] Lead error:", err.message);
    }
  }

  retryAsync(fn, label, maxRetries = 3) {
    const attempt = (n) => {
      fn().catch((err) => {
        if (n >= maxRetries) {
          console.error(`[Archive] ${label} failed after ${maxRetries} retries:`, err?.message || err);
          return;
        }
        const delayMs = 1000 * Math.pow(2, n);
        setTimeout(() => attempt(n + 1), delayMs);
      });
    };
    attempt(0);
  }

  async close() {
    await this.redis.quit();
  }
}

module.exports = {
  ConversationManager,
  CONVERSATION_STATES: STATES,
  STATES,
  VALID_TRANSITIONS,
};
