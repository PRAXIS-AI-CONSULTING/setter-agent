const { randomUUID } = require("crypto");
const CalendlyClient = require("./calendly");
const CalcomClient = require("./calcom");
const { getSupabase } = require("../../lib/supabase");

class BookingManager {
  constructor({ calendarConfig = {}, tenantId, providerClient } = {}) {
    this.tenantId = tenantId || "default";
    this.rawConfig = calendarConfig || {};
    this.provider = (calendarConfig.provider || "calendly").toLowerCase();
    this.slotConfig = calendarConfig.slot_presentation || {};

    if (providerClient) {
      this.client = providerClient;
    } else if (this.provider === "calcom" || this.provider === "cal.com") {
      this.provider = "calcom";
      this.client = new CalcomClient({
        apiKey: calendarConfig.calcom_api_key || calendarConfig.api_key,
        eventTypeId: calendarConfig.calcom_event_type_id || calendarConfig.event_type_id,
        timezone: this.slotConfig.timezone || calendarConfig.timezone,
      });
    } else {
      this.provider = "calendly";
      this.client = new CalendlyClient({
        apiKey: calendarConfig.calendly_api_key || calendarConfig.api_key,
        eventTypeUri:
          calendarConfig.calendly_event_type_uri ||
          calendarConfig.event_type_uri ||
          process.env.CALENDLY_EVENT_TYPE_URI,
        timezone: this.slotConfig.timezone || calendarConfig.timezone,
      });
    }
  }

  getFallbackLink() {
    return (
      this.rawConfig.fallback_link ||
      this.rawConfig.calendly_link ||
      this.rawConfig.calcom_link ||
      ""
    );
  }

  async getAvailableSlots() {
    const lookaheadDays = Number(this.slotConfig.lookahead_days || 7);
    const maxSlots = Number(this.slotConfig.max_slots || 5);
    const now = new Date();
    const end = new Date(now.getTime() + lookaheadDays * 24 * 60 * 60 * 1000);
    const timezone = this.slotConfig.timezone || this.rawConfig.timezone || "UTC";

    const availability = await this.client.getAvailability({
      startDate: now,
      endDate: end,
      timezone,
    });

    let normalized = this.normalizeAvailability(availability);
    normalized = this.filterByPreferredTimes(normalized);
    normalized = this.applyBuffer(normalized, Number(this.rawConfig.buffer_minutes || 0));
    normalized = normalized.slice(0, maxSlots);

    const slots = normalized.map((slot, index) => ({
      index: index + 1,
      startTime: slot.startTime,
      endTime: slot.endTime,
      display: this.formatSlot(slot.startTime, timezone),
    }));

    const presentationText =
      slots.length === 0
        ? "I don't have open slots in the current window."
        : `I have:\n${slots.map((slot) => `${slot.index}. ${slot.display}`).join("\n")}`;

    return { slots, presentationText };
  }

  normalizeAvailability(availability) {
    if (!availability) return [];

    if (Array.isArray(availability)) {
      return availability
        .map((slot) => ({
          startTime:
            slot.start_time || slot.start || slot.time || slot.dateTime || slot.startTime,
          endTime: slot.end_time || slot.end || slot.endTime || null,
        }))
        .filter((slot) => slot.startTime);
    }

    const collection = availability.collection || availability.slots || [];
    return collection
      .map((slot) => ({
        startTime: slot.start_time || slot.start || slot.startTime,
        endTime: slot.end_time || slot.end || slot.endTime || null,
      }))
      .filter((slot) => slot.startTime);
  }

  filterByPreferredTimes(slots) {
    const preferred = this.slotConfig.preferred_times || [];
    if (!preferred.length) return slots;

    return slots
      .map((slot) => {
        const dt = new Date(slot.startTime);
        const hh = `${String(dt.getUTCHours()).padStart(2, "0")}:${String(
          dt.getUTCMinutes(),
        ).padStart(2, "0")}`;
        const score = preferred.includes(hh) ? 0 : 1;
        return { ...slot, _priorityScore: score };
      })
      .sort((a, b) => a._priorityScore - b._priorityScore)
      .map((slot) => ({
        startTime: slot.startTime,
        endTime: slot.endTime,
      }));
  }

  applyBuffer(slots, bufferMinutes) {
    if (!bufferMinutes || slots.length <= 1) return slots;

    const selected = [];
    let lastAccepted = null;

    for (const slot of slots) {
      const startMs = new Date(slot.startTime).getTime();
      if (!lastAccepted) {
        selected.push(slot);
        lastAccepted = startMs;
        continue;
      }

      if (startMs - lastAccepted >= bufferMinutes * 60 * 1000) {
        selected.push(slot);
        lastAccepted = startMs;
      }
    }

    return selected;
  }

  formatSlot(startTime, timezone) {
    const dt = new Date(startTime);
    return dt.toLocaleString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: timezone,
      timeZoneName: "short",
    });
  }

  async parseSlotSelection(userMessage = "", availableSlots = []) {
    if (!Array.isArray(availableSlots) || availableSlots.length === 0) return null;

    const normalized = String(userMessage || "").toLowerCase();

    const directNumberMatch = normalized.match(/\b([1-9]|10)\b/);
    if (directNumberMatch) {
      const slot = availableSlots.find(
        (candidate) => candidate.index === Number(directNumberMatch[1]),
      );
      if (slot) return slot;
    }

    const ordinalMap = {
      first: 1,
      second: 2,
      third: 3,
      fourth: 4,
      fifth: 5,
    };

    for (const [word, index] of Object.entries(ordinalMap)) {
      if (normalized.includes(word)) {
        const slot = availableSlots.find((candidate) => candidate.index === index);
        if (slot) return slot;
      }
    }

    const byDisplay = availableSlots.find((slot) => {
      const display = String(slot.display || "").toLowerCase();
      return (
        display.includes(normalized) ||
        normalized.includes(display.split(" ")[0]) ||
        normalized.includes(String(slot.index))
      );
    });

    return byDisplay || null;
  }

  async createBooking({ slot, leadPhone, leadName, leadEmail }) {
    if (!slot) throw new Error("slot is required");

    // Re-validate slot availability before booking
    try {
      const slotStart = new Date(slot.startTime);
      const windowStart = new Date(slotStart.getTime() - 5 * 60 * 1000);
      const windowEnd = new Date(slotStart.getTime() + 5 * 60 * 1000);
      const timezone = this.slotConfig.timezone || this.rawConfig.timezone || "UTC";

      const availability = await this.client.getAvailability({
        startDate: windowStart,
        endDate: windowEnd,
        timezone,
      });

      const normalized = this.normalizeAvailability(availability);
      const slotStillAvailable = normalized.some((s) => {
        const sStart = new Date(s.startTime).getTime();
        return Math.abs(sStart - slotStart.getTime()) < 60000;
      });

      if (!slotStillAvailable && normalized.length > 0) {
        throw new Error("Selected slot is no longer available");
      }
    } catch (error) {
      if (error.message === "Selected slot is no longer available") throw error;
      // If re-validation API call fails, proceed optimistically
      console.warn("[booking-manager] Slot re-validation failed, proceeding optimistically:", error.message);
    }

    const booking = await this.client.createBooking({
      email: leadEmail,
      name: leadName,
      phone: leadPhone,
      startTime: slot.startTime,
      endTime: slot.endTime,
      timezone: this.slotConfig.timezone || this.rawConfig.timezone,
      questions: {},
    });

    const appointmentId = await this.saveAppointment({
      leadPhone,
      leadName,
      leadEmail,
      slot,
      booking,
    });

    return {
      appointmentId,
      scheduledAt: slot.startTime,
      meetingLink: booking.meetingLink || this.getFallbackLink(),
      providerBookingId: booking.bookingId,
    };
  }

  async saveAppointment({ leadPhone, leadName, leadEmail, slot, booking }) {
    const generatedId = randomUUID();

    try {
      const supabase = getSupabase();
      const payload = {
        id: generatedId,
        tenant_id: this.tenantId,
        lead_phone: leadPhone,
        calendar_provider: this.provider,
        external_booking_id: booking.bookingId || null,
        scheduled_at: slot.startTime,
        meeting_link: booking.meetingLink || null,
        lead_name: leadName || null,
        lead_email: leadEmail || null,
      };

      const { data, error } = await supabase
        .from("appointments")
        .insert(payload)
        .select("id")
        .single();

      if (!error && data?.id) return data.id;
      if (error) {
        console.warn("[booking-manager] appointment insert fallback:", error.message);
      }
    } catch (error) {
      // Supabase can be intentionally absent in local or tests.
    }

    return generatedId;
  }

  async cancelBooking(appointmentId) {
    if (!appointmentId) throw new Error("appointmentId is required");

    let appointment = null;
    try {
      const supabase = getSupabase();
      const { data } = await supabase
        .from("appointments")
        .select("*")
        .eq("id", appointmentId)
        .single();
      appointment = data || null;

      if (appointment?.external_booking_id) {
        await this.client.cancelBooking(appointment.external_booking_id, "Cancelled by setter");
      }

      await supabase
        .from("appointments")
        .update({ status: "cancelled" })
        .eq("id", appointmentId);
    } catch (error) {
      if (appointment?.external_booking_id) {
        await this.client.cancelBooking(appointment.external_booking_id, "Cancelled by setter");
      }
    }

    return { success: true, appointmentId };
  }

  async rescheduleBooking(appointmentId, newSlot, leadContext = {}) {
    // Create new booking FIRST to avoid losing the slot
    const newBooking = await this.createBooking({
      slot: newSlot,
      leadPhone: leadContext.leadPhone,
      leadName: leadContext.leadName,
      leadEmail: leadContext.leadEmail,
    });

    try {
      await this.cancelBooking(appointmentId);
    } catch (error) {
      console.warn("[booking-manager] Failed to cancel old booking after reschedule:", error.message);
    }

    return newBooking;
  }
}

module.exports = BookingManager;
