const NoShowHandler = require("../src/workflows/noshow-handler");

const mockAppointments = [
  {
    id: "appt-1",
    tenant_id: "tenant-1",
    lead_phone: "+123",
    lead_name: "Lead",
    scheduled_at: new Date(Date.now() - 3600000).toISOString(),
    status: "no_show",
    no_show_followup_count: 0,
    conversation_id: "conv-1",
  },
];

jest.mock("../src/lib/supabase", () => ({
  getSupabase: () => ({
    from: () => ({
      update: () => ({
        eq: () => ({
          eq: () => ({
            lt: () => ({
              select: async () => ({ data: mockAppointments }),
            }),
          }),
          // For simple update().eq() calls (handleNoShow followup count)
        }),
      }),
    }),
  }),
}));

describe("NoShowHandler", () => {
  test("detectNoShows atomically claims rows and sends re-engagement", async () => {
    const sendText = jest.fn(async () => {});
    const handler = new NoShowHandler({
      tenantId: "tenant-1",
      messagingClient: { sendText },
      bookingManager: {
        getAvailableSlots: jest.fn(async () => ({
          slots: [
            {
              index: 1,
              startTime: "2026-03-04T10:00:00.000Z",
              display: "Tuesday at 10:00",
            },
          ],
        })),
      },
      conversationManager: {
        getConversation: jest.fn(async () => ({ leadData: { name: "Lead" } })),
        updateState: jest.fn(async () => {}),
        updateField: jest.fn(async () => {}),
      },
      noshowConfig: {
        grace_period_minutes: 15,
        reengagement_attempts: 2,
        message_template: "Hey {{name}}, we missed you",
      },
    });

    const rows = await handler.detectNoShows();

    expect(rows).toHaveLength(1);
    // Atomic claim: status already set to no_show by the update query
    expect(rows[0].status).toBe("no_show");
    expect(sendText).toHaveBeenCalled();
  });

  test("handleRescheduleResponse books a new slot", async () => {
    const handler = new NoShowHandler({
      tenantId: "tenant-1",
      bookingManager: {
        parseSlotSelection: jest.fn(async (_msg, slots) => slots[0]),
        createBooking: jest.fn(async () => ({
          appointmentId: "appt-2",
          scheduledAt: "2026-03-05T10:00:00.000Z",
          meetingLink: "https://meet.example/2",
        })),
      },
      conversationManager: {
        updateField: jest.fn(async () => {}),
        updateState: jest.fn(async () => {}),
      },
      reminderEngine: { scheduleReminders: jest.fn(async () => {}) },
    });

    const result = await handler.handleRescheduleResponse("+123", "1", {
      leadData: { name: "Lead", email: "lead@test.com" },
      pendingSlots: [{ index: 1, startTime: "2026-03-05T10:00:00.000Z" }],
    });

    expect(result.action).toBe("rescheduled");
    expect(result.booking.appointmentId).toBe("appt-2");
  });

  test("compileTemplate uses replaceAll safely", () => {
    const handler = new NoShowHandler({ tenantId: "tenant-1" });
    const result = handler.compileTemplate("Hey {{name}}, check {{name}} again", {
      name: "Test$User",
    });
    expect(result).toBe("Hey Test$User, check Test$User again");
  });
});
