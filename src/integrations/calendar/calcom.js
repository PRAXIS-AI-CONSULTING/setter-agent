/**
 * Cal.com integration helper
 */

const axios = require("axios");

class CalcomClient {
  constructor(config = {}) {
    this.apiKey = config.apiKey || process.env.CALCOM_API_KEY;
    this.baseUrl =
      config.baseUrl ||
      process.env.CALCOM_API_BASE_URL ||
      "https://api.cal.com";
    this.eventTypeId = config.eventTypeId || process.env.CALCOM_EVENT_TYPE_ID;
    this.timezone = config.timezone || process.env.TZ || "America/Santiago";
  }

  get isConfigured() {
    return Boolean(this.apiKey && this.eventTypeId);
  }

  async request(method, endpoint, data = {}, params = {}) {
    if (!this.apiKey) {
      return { success: false, error: "Cal.com API key is not configured" };
    }

    const headers = {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
    };

    try {
      const response = await axios({
        method,
        url: `${this.baseUrl}${endpoint}`,
        data,
        params,
        headers,
      });
      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      console.error(
        "Cal.com API error:",
        error.response?.data || error.message,
      );
      return {
        success: false,
        error: error.response?.data?.error || error.message,
        status: error.response?.status,
      };
    }
  }

  /**
   * Get available slots for a given event type
   * @param {object} payload
   * @returns {Promise<object>}
   */
  async getAvailability(payload = {}) {
    if (!this.isConfigured) {
      return [];
    }

    const params = {
      eventTypeId: payload.eventTypeId || this.eventTypeId,
      startTime: payload.startTime || payload.start,
      endTime: payload.endTime || payload.end,
      timezone: payload.timezone || this.timezone,
      ...payload.filters,
    };

    const response = await this.request("GET", "/v2/slots", {}, params);
    if (response.success) {
      return response.data?.slots || response.data?.data || [];
    }

    // Optional compatibility fallback for older endpoint style
    const fallback = await this.request(
      "GET",
      "/v1/slots",
      {},
      {
        eventType: params.eventTypeId,
        startTime: params.startTime,
        endTime: params.endTime,
        timezone: params.timezone,
      },
    );
    return fallback.success
      ? fallback.data?.slots || fallback.data?.data || []
      : [];
  }

  /**
   * Create booking from AI flow or integration flow
   * @param {object} bookingData
   * @returns {Promise<object>}
   */
  async createBooking(bookingData = {}) {
    if (!this.isConfigured) {
      return { success: false, error: "Cal.com API key is not configured" };
    }

    const payload = {
      eventTypeId: bookingData.eventTypeId || this.eventTypeId,
      start: bookingData.start,
      end: bookingData.end,
      attendees: bookingData.attendees || [
        {
          email: bookingData.email || "noreply@speed-to-lead.local",
          name: bookingData.name || "",
          phoneNumber: bookingData.phone || "",
        },
      ],
      timeZone: bookingData.timeZone || this.timezone,
      answers: bookingData.answers || {},
    };

    const response = await this.request("POST", "/v2/bookings", payload);
    if (response.success) {
      return {
        ...response,
        bookingId: response.data?.id || response.data?.booking?.id,
      };
    }

    // Fallback to first-gen endpoint format
    const legacy = await this.request("POST", "/v1/bookings", {
      ...payload,
    });
    return legacy.success
      ? {
          ...legacy,
          bookingId: legacy.data?.id || legacy.data?.booking?.id,
        }
      : legacy;
  }

  formatSlotsForPresentation(
    availableSlots = [],
    { maxSlots = 5, preferredTimes = [], timezone = this.timezone } = {},
  ) {
    const normalized = (Array.isArray(availableSlots) ? availableSlots : [])
      .map((slot) => ({
        startTime:
          slot.startTime || slot.start || slot.start_time || slot.time || null,
        endTime: slot.endTime || slot.end || slot.end_time || null,
      }))
      .filter((slot) => slot.startTime);

    const prioritized = normalized
      .map((slot) => {
        const date = new Date(slot.startTime);
        const hhmm = `${String(date.getHours()).padStart(2, "0")}:${String(
          date.getMinutes(),
        ).padStart(2, "0")}`;
        const preferredIndex = preferredTimes.indexOf(hhmm);
        return {
          ...slot,
          _priority: preferredIndex >= 0 ? preferredIndex : 999,
        };
      })
      .sort((a, b) => a._priority - b._priority);

    return prioritized.slice(0, maxSlots).map((slot, idx) => ({
      index: idx + 1,
      startTime: slot.startTime,
      endTime: slot.endTime,
      display: new Date(slot.startTime).toLocaleString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: timezone,
      }),
    }));
  }

  async cancelBooking(bookingId, reason = "Cancelled by requester") {
    if (!bookingId) {
      return { success: false, error: "bookingId is required" };
    }

    const response = await this.request(
      "DELETE",
      `/v1/bookings/${encodeURIComponent(bookingId)}`,
      { reason },
    );
    return response;
  }

  async rescheduleBooking(bookingId, newStartTime) {
    if (!bookingId || !newStartTime) {
      return {
        success: false,
        error: "bookingId and newStartTime are required",
      };
    }

    return this.request(
      "PATCH",
      `/v1/bookings/${encodeURIComponent(bookingId)}/reschedule`,
      { start: newStartTime },
    );
  }

  /**
   * Parse Cal.com webhook payload
   * @param {object} payload
   * @returns {object|null}
   */
  static parseWebhook(payload = {}) {
    if (!payload || Object.keys(payload).length === 0) return null;

    const eventType = payload.triggerEvent || payload.type || payload.event;
    const isBookingEvent =
      eventType === "booking.created" ||
      eventType === "booking.confirmed" ||
      eventType === "booking.cancelled" ||
      eventType === "booking.completed" ||
      payload.payload?.booking;
    if (!isBookingEvent) return null;

    const bookingPayload = payload.payload || payload.data || payload;
    const booking = bookingPayload.booking || bookingPayload;
    const invitee = bookingPayload.user || bookingPayload.invitee || {};

    return {
      eventType,
      bookingId: booking.id || booking.bookingId,
      startsAt: booking.start || booking.startsAt || booking.startTime,
      endsAt: booking.end || booking.endsAt || booking.endTime,
      attendee: {
        name: invitee.name || invitee.fullName || booking.name,
        email: invitee.email,
        phone: invitee.phoneNumber || invitee.phone || bookingPayload.phone,
      },
      eventTitle: booking.title || bookingPayload.title,
      raw: payload,
    };
  }

  static isBookingCreatedEvent(payload = {}) {
    const eventType = payload.triggerEvent || payload.type || payload.event;
    return eventType === "booking.created" || eventType === "booking.confirmed";
  }
}

module.exports = CalcomClient;
