const crypto = require("crypto");
const axios = require("axios");
const CalendlyClient = require("../src/integrations/calendar/calendly");

jest.mock("axios");

describe("CalendlyClient", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("getAvailability calls event_type_available_times endpoint", async () => {
    axios.mockResolvedValueOnce({ data: { collection: [] } });

    const client = new CalendlyClient({
      apiKey: "api-key",
      eventTypeUri: "https://api.calendly.com/event_types/123",
    });

    await client.getAvailability({
      startDate: new Date("2026-03-01T00:00:00.000Z"),
      endDate: new Date("2026-03-07T00:00:00.000Z"),
    });

    expect(axios).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "GET",
        url: "/event_type_available_times",
      }),
    );
  });

  test("createBooking creates scheduling link", async () => {
    axios.mockResolvedValueOnce({
      data: { resource: { uri: "booking-1", booking_url: "https://calendly.com/s/abc" } },
    });

    const client = new CalendlyClient({
      apiKey: "api-key",
      eventTypeUri: "https://api.calendly.com/event_types/123",
    });

    const result = await client.createBooking({
      email: "lead@test.com",
      name: "Lead",
      startTime: "2026-03-05T14:00:00.000Z",
    });

    expect(result.bookingId).toBe("booking-1");
    expect(result.meetingLink).toContain("https://");
  });

  test("parseWebhook supports created and canceled events", () => {
    const created = CalendlyClient.parseWebhook({
      event: "invitee.created",
      payload: {
        scheduled_event: { uri: "evt-1", start_time: "2026-03-05T14:00:00.000Z" },
        invitee: { name: "Lead", email: "lead@test.com", phone_number: "+123" },
      },
    });

    expect(created.status).toBe("scheduled");

    const canceled = CalendlyClient.parseWebhook({
      event: "invitee.canceled",
      payload: {
        scheduled_event: { uri: "evt-1", start_time: "2026-03-05T14:00:00.000Z" },
        invitee: { name: "Lead", email: "lead@test.com", phone_number: "+123" },
      },
    });

    expect(canceled.status).toBe("cancelled");
  });

  test("verifySignature validates HMAC header", () => {
    const key = "secret";
    const payload = JSON.stringify({ hello: "world" });
    const timestamp = "1700000000";
    const signedPayload = `${timestamp}.${payload}`;
    const digest = crypto
      .createHmac("sha256", key)
      .update(signedPayload)
      .digest("hex");

    const header = `t=${timestamp},v1=${digest}`;
    expect(CalendlyClient.verifySignature(header, payload, key)).toBe(true);
    expect(CalendlyClient.verifySignature(header, payload, "wrong")).toBe(false);
  });
});
