const BookingManager = require("../src/integrations/calendar/booking-manager");

jest.mock("../src/lib/supabase", () => ({
  getSupabase: () => ({
    from: () => ({
      insert: () => ({
        select: () => ({ single: async () => ({ data: { id: "appt-1" } }) }),
      }),
      select: () => ({
        eq: () => ({ single: async () => ({ data: null }) }),
      }),
      update: () => ({ eq: async () => ({}) }),
    }),
  }),
}));

describe("BookingManager", () => {
  test("getAvailableSlots formats and limits slots", async () => {
    const providerClient = {
      getAvailability: jest.fn(async () => ({
        collection: [
          { start_time: "2026-03-04T10:00:00.000Z", end_time: "2026-03-04T10:30:00.000Z" },
          { start_time: "2026-03-04T11:00:00.000Z", end_time: "2026-03-04T11:30:00.000Z" },
        ],
      })),
    };

    const manager = new BookingManager({
      tenantId: "tenant-1",
      calendarConfig: {
        provider: "calendly",
        slot_presentation: { max_slots: 1, timezone: "UTC" },
      },
      providerClient,
    });

    const result = await manager.getAvailableSlots();
    expect(result.slots).toHaveLength(1);
    expect(result.presentationText).toContain("1.");
  });

  test("parseSlotSelection supports numeric and ordinal", async () => {
    const manager = new BookingManager({
      tenantId: "tenant-1",
      calendarConfig: { provider: "calendly" },
      providerClient: { getAvailability: jest.fn() },
    });

    const slots = [
      { index: 1, startTime: "2026-03-04T10:00:00.000Z", display: "Tuesday at 10:00 AM" },
      { index: 2, startTime: "2026-03-04T11:00:00.000Z", display: "Tuesday at 11:00 AM" },
    ];

    expect((await manager.parseSlotSelection("1", slots)).index).toBe(1);
    expect((await manager.parseSlotSelection("the second one", slots)).index).toBe(2);
  });

  test("createBooking persists appointment and returns normalized payload", async () => {
    const providerClient = {
      createBooking: jest.fn(async () => ({
        bookingId: "ext-1",
        meetingLink: "https://meet.example/1",
      })),
    };

    const manager = new BookingManager({
      tenantId: "tenant-1",
      calendarConfig: { provider: "calendly" },
      providerClient,
    });

    const booking = await manager.createBooking({
      slot: {
        startTime: "2026-03-04T10:00:00.000Z",
        endTime: "2026-03-04T10:30:00.000Z",
      },
      leadPhone: "+15551234567",
      leadName: "John",
      leadEmail: "john@test.com",
    });

    expect(booking.appointmentId).toBe("appt-1");
    expect(booking.meetingLink).toContain("https://");
    expect(providerClient.createBooking).toHaveBeenCalled();
  });

  test("createBooking re-validates slot availability", async () => {
    const providerClient = {
      getAvailability: jest.fn(async () => [
        { start_time: "2026-03-04T10:00:00.000Z", end_time: "2026-03-04T10:30:00.000Z" },
      ]),
      createBooking: jest.fn(async () => ({
        bookingId: "ext-2",
        meetingLink: "https://meet.example/2",
      })),
    };

    const manager = new BookingManager({
      tenantId: "tenant-1",
      calendarConfig: { provider: "calendly" },
      providerClient,
    });

    const booking = await manager.createBooking({
      slot: { startTime: "2026-03-04T10:00:00.000Z", endTime: "2026-03-04T10:30:00.000Z" },
      leadPhone: "+15551234567",
      leadName: "John",
      leadEmail: "john@test.com",
    });

    // getAvailability called twice: once for re-validation
    expect(providerClient.getAvailability).toHaveBeenCalled();
    expect(booking.appointmentId).toBeDefined();
  });

  test("createBooking throws when slot no longer available", async () => {
    const providerClient = {
      getAvailability: jest.fn(async () => [
        // Returns a different slot, not the requested one
        { start_time: "2026-03-04T14:00:00.000Z", end_time: "2026-03-04T14:30:00.000Z" },
      ]),
      createBooking: jest.fn(),
    };

    const manager = new BookingManager({
      tenantId: "tenant-1",
      calendarConfig: { provider: "calendly" },
      providerClient,
    });

    await expect(
      manager.createBooking({
        slot: { startTime: "2026-03-04T10:00:00.000Z", endTime: "2026-03-04T10:30:00.000Z" },
        leadPhone: "+15551234567",
        leadName: "John",
        leadEmail: "john@test.com",
      }),
    ).rejects.toThrow("Selected slot is no longer available");
  });

  test("rescheduleBooking creates new booking before cancelling old", async () => {
    const callOrder = [];
    const providerClient = {
      getAvailability: jest.fn(async () => []),
      createBooking: jest.fn(async () => {
        callOrder.push("create");
        return { bookingId: "ext-new", meetingLink: "https://meet.example/new" };
      }),
      cancelBooking: jest.fn(async () => {
        callOrder.push("cancel");
      }),
    };

    const manager = new BookingManager({
      tenantId: "tenant-1",
      calendarConfig: { provider: "calendly" },
      providerClient,
    });

    const result = await manager.rescheduleBooking("old-appt-id", {
      startTime: "2026-03-05T10:00:00.000Z",
      endTime: "2026-03-05T10:30:00.000Z",
    }, {
      leadPhone: "+15551234567",
      leadName: "John",
      leadEmail: "john@test.com",
    });

    expect(result.meetingLink).toContain("https://");
    // Create should happen before cancel
    expect(callOrder[0]).toBe("create");
  });

  test("getFallbackLink returns configured fallback", () => {
    const manager = new BookingManager({
      tenantId: "tenant-1",
      calendarConfig: {
        provider: "calendly",
        fallback_link: "https://fallback.example",
      },
      providerClient: { getAvailability: jest.fn() },
    });

    expect(manager.getFallbackLink()).toBe("https://fallback.example");
  });
});
