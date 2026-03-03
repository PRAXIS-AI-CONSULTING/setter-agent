const { getSupabase } = require("../lib/supabase");
const { CONVERSATION_STATES } = require("./conversation-state");

class NoShowHandler {
  constructor({
    tenantId,
    supabase,
    messagingClient,
    bookingManager,
    conversationManager,
    noshowConfig,
    companyConfig,
    nurtureEngine,
    reminderEngine,
  } = {}) {
    this.tenantId = tenantId || "default";
    this.supabase = supabase;
    this.messagingClient = messagingClient;
    this.bookingManager = bookingManager;
    this.conversationManager = conversationManager;
    this.noshowConfig = noshowConfig || {};
    this.companyConfig = companyConfig || {};
    this.nurtureEngine = nurtureEngine;
    this.reminderEngine = reminderEngine;
    this.pollIntervalMs = Number(
      process.env.NOSHOW_POLL_INTERVAL_MS ||
        this.noshowConfig.poll_interval_ms ||
        5 * 60 * 1000,
    );
    this.timer = null;
  }

  startPolling() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.detectNoShows().catch((error) => {
        console.error("[noshow-handler] detect error:", error.message);
      });
    }, this.pollIntervalMs);
  }

  stopPolling() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async detectNoShows() {
    const grace = Number(this.noshowConfig.grace_period_minutes || 15);
    const threshold = new Date(Date.now() - grace * 60 * 1000).toISOString();

    let appointments = [];
    try {
      const supabase = this.supabase || getSupabase();
      // Atomic claim: UPDATE ... WHERE status='scheduled' to prevent duplicate processing
      const { data } = await supabase
        .from("appointments")
        .update({ status: "no_show" })
        .eq("tenant_id", this.tenantId)
        .eq("status", "scheduled")
        .lt("scheduled_at", threshold)
        .select("*");
      appointments = data || [];
    } catch {
      return [];
    }

    for (const appointment of appointments) {
      await this.handleNoShow(appointment);
    }

    return appointments;
  }

  async handleNoShow(appointment) {
    const maxAttempts = Number(this.noshowConfig.reengagement_attempts || 2);
    const currentAttempts = Number(appointment.no_show_followup_count || 0);

    // Status already set to no_show by atomic claim in detectNoShows()

    if (currentAttempts < maxAttempts) {
      const slots = await this.bookingManager.getAvailableSlots();
      const slotText = slots.slots.map((slot) => `${slot.index}. ${slot.display}`).join("\n");
      const template =
        this.noshowConfig.message_template ||
        "Hey {{name}}, looks like we missed you today. No worries - want to reschedule?";

      const conversation = this.conversationManager
        ? await this.conversationManager.getConversation(appointment.lead_phone)
        : null;

      const message = this.compileTemplate(template, {
        name: conversation?.leadData?.name || appointment.lead_name || "there",
      });

      await this.sendMessage(appointment.lead_phone, `${message}\n\n${slotText}`);
      await this.updateAppointment(appointment.id, {
        no_show_followup_count: currentAttempts + 1,
      });

      if (this.conversationManager) {
        await this.conversationManager.updateState(
          appointment.lead_phone,
          CONVERSATION_STATES.RESCHEDULED,
        );
        await this.conversationManager.updateField(
          appointment.lead_phone,
          "pendingSlots",
          slots.slots,
        );
      }

      return;
    }

    if (this.nurtureEngine) {
      await this.nurtureEngine.startSequence(
        appointment.lead_phone,
        "no_show",
        appointment.conversation_id,
      );
    }

    if (this.conversationManager) {
      await this.conversationManager.updateState(
        appointment.lead_phone,
        CONVERSATION_STATES.NURTURE,
      );
    }
  }

  async handleRescheduleResponse(phone, message, conversation) {
    if (!conversation?.pendingSlots?.length) {
      return {
        text: "I can help you reschedule. Let me fetch fresh availability.",
        action: "reschedule_fetch_slots",
      };
    }

    const selectedSlot = await this.bookingManager.parseSlotSelection(
      message,
      conversation.pendingSlots,
    );

    if (!selectedSlot) {
      return {
        text: "Could you tell me which slot works (1, 2, 3...)?",
        action: "reschedule_reprompt",
      };
    }

    const booking = await this.bookingManager.createBooking({
      slot: selectedSlot,
      leadPhone: phone,
      leadName: conversation.leadData?.name || "Lead",
      leadEmail: conversation.leadData?.email || "",
    });

    if (this.reminderEngine) {
      await this.reminderEngine.scheduleReminders(
        booking.appointmentId,
        booking.scheduledAt,
        phone,
        { meetingLink: booking.meetingLink },
      );
    }

    if (this.conversationManager) {
      await this.conversationManager.updateField(phone, "appointmentId", booking.appointmentId);
      await this.conversationManager.updateField(phone, "appointmentAt", booking.scheduledAt);
      await this.conversationManager.updateField(phone, "meetingLink", booking.meetingLink);
      await this.conversationManager.updateField(phone, "pendingSlots", null);
      await this.conversationManager.updateState(phone, CONVERSATION_STATES.REMINDER);
    }

    return {
      text: `Great, you're rescheduled for ${new Date(booking.scheduledAt).toLocaleString()}. ${booking.meetingLink}`,
      action: "rescheduled",
      booking,
    };
  }

  async markCompleted(appointmentId) {
    await this.updateAppointment(appointmentId, { status: "completed" });
  }

  async updateAppointment(appointmentId, updates) {
    try {
      const supabase = this.supabase || getSupabase();
      await supabase.from("appointments").update(updates).eq("id", appointmentId);
    } catch (error) {
      // Supabase can be intentionally absent in tests/local.
    }
  }

  async sendMessage(phone, text) {
    if (!this.messagingClient) return;

    if (typeof this.messagingClient.sendText === "function") {
      await this.messagingClient.sendText(phone, text);
      return;
    }

    if (typeof this.messagingClient.sendSMS === "function") {
      await this.messagingClient.sendSMS(phone, text);
    }
  }

  compileTemplate(template, vars = {}) {
    let output = template || "";
    for (const [key, value] of Object.entries(vars)) {
      output = output.replaceAll(`{{${key}}}`, value || "");
    }
    return output;
  }
}

module.exports = NoShowHandler;
