const axios = require("axios");
const crypto = require("crypto");

class CalendlyClient {
  constructor({ apiKey, eventTypeUri, timezone, baseUrl } = {}) {
    this.apiKey = apiKey || process.env.CALENDLY_API_KEY;
    this.eventTypeUri = eventTypeUri || process.env.CALENDLY_EVENT_TYPE_URI;
    this.timezone = timezone || process.env.TZ || "UTC";
    this.baseUrl = baseUrl || "https://api.calendly.com";
  }

  get isConfigured() {
    return Boolean(this.apiKey && this.eventTypeUri);
  }

  async request(method, endpoint, { params, data } = {}) {
    const headers = {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
    };

    const response = await axios({
      method,
      baseURL: this.baseUrl,
      url: endpoint,
      params,
      data,
      headers,
      timeout: 15000,
    });

    return response.data;
  }

  async getAvailability({ startDate, endDate, timezone } = {}) {
    if (!this.isConfigured) return { collection: [] };

    const start = startDate || new Date();
    const end = endDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    return this.request("GET", "/event_type_available_times", {
      params: {
        event_type: this.eventTypeUri,
        start_time: new Date(start).toISOString(),
        end_time: new Date(end).toISOString(),
        timezone: timezone || this.timezone,
      },
    });
  }

  async createBooking({ email, name, phone, startTime, timezone, questions } = {}) {
    if (!this.isConfigured) {
      throw new Error("Calendly is not configured");
    }

    // Calendly can generate one-time scheduling links for an event type.
    const data = await this.request("POST", "/scheduling_links", {
      data: {
        owner: this.eventTypeUri,
        owner_type: "EventType",
        max_event_count: 1,
      },
    });

    const link = data?.resource?.booking_url || data?.resource?.url;

    return {
      bookingId: data?.resource?.uri || `calendly_${Date.now()}`,
      scheduledAt: startTime || null,
      meetingLink: link,
      invitee: {
        email,
        name,
        phone,
        timezone: timezone || this.timezone,
        questions: questions || {},
      },
      raw: data,
    };
  }

  async cancelBooking(eventUuid, reason = "Cancelled by requester") {
    if (!this.apiKey) {
      throw new Error("Calendly is not configured");
    }

    return this.request("POST", `/scheduled_events/${eventUuid}/cancellation`, {
      data: { reason },
    });
  }

  static parseWebhook(payload = {}) {
    if (!payload || typeof payload !== "object") return null;
    const eventType = payload.event || payload.triggerEvent || payload.type;
    if (!eventType) return null;
    if (!["invitee.created", "invitee.canceled"].includes(eventType)) {
      return null;
    }

    const scheduledEvent = payload.payload?.scheduled_event || payload.payload?.event || {};
    const invitee = payload.payload?.invitee || {};
    const questionPhone =
      invitee.questions_and_answers?.find((item) => {
        const question = String(item?.question || "").toLowerCase();
        return question.includes("phone") || question.includes("tel");
      })?.answer || null;

    return {
      type: eventType,
      bookingId:
        scheduledEvent.uri ||
        scheduledEvent.id ||
        payload.payload?.scheduled_event?.uuid ||
        null,
      startsAt: scheduledEvent.start_time || scheduledEvent.startTime || null,
      attendee: {
        name: invitee.name || null,
        email: invitee.email || null,
        phone: invitee.phone_number || invitee.phone || questionPhone,
      },
      status: eventType === "invitee.canceled" ? "cancelled" : "scheduled",
      raw: payload,
    };
  }

  static verifySignature(signatureHeader, payload, webhookSigningKey) {
    if (!signatureHeader || !payload || !webhookSigningKey) return false;

    const header = String(signatureHeader);
    let timestamp = "";
    let signature = "";

    if (header.includes(",")) {
      const pairs = header.split(",").map((part) => part.trim());
      for (const pair of pairs) {
        const [key, value] = pair.split("=");
        if (key === "t") timestamp = value;
        if (key === "v1") signature = value;
      }
    } else {
      signature = header.replace(/^sha256=/i, "");
    }

    const rawPayload = typeof payload === "string" ? payload : JSON.stringify(payload);
    const signedPayload = timestamp ? `${timestamp}.${rawPayload}` : rawPayload;
    const expected = crypto
      .createHmac("sha256", webhookSigningKey)
      .update(signedPayload)
      .digest("hex");

    try {
      return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
    } catch {
      return false;
    }
  }
}

module.exports = CalendlyClient;
