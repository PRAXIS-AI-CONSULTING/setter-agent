const QualificationEngine = require("../src/workflows/qualification-engine");

function buildConversationManager() {
  const conversation = {
    id: "conv-1",
    state: "init",
    leadData: { name: "Lead", email: "lead@test.com" },
    qualificationData: {},
    currentQuestionIndex: 0,
    pendingSlots: null,
    messages: [],
  };

  return {
    getOrCreate: jest.fn(async () => conversation),
    createConversation: jest.fn(async () => conversation),
    getConversation: jest.fn(async () => conversation),
    addMessage: jest.fn(async () => {}),
    updateState: jest.fn(async (_phone, state) => {
      conversation.state = state;
      return conversation;
    }),
    updateQualificationData: jest.fn(async (_phone, key, value) => {
      conversation.qualificationData[key] = value;
      return conversation;
    }),
    updateField: jest.fn(async (_phone, key, value) => {
      conversation[key] = value;
      return conversation;
    }),
    getMessageHistory: jest.fn(async () => []),
    setScore: jest.fn(async (_phone, score) => {
      conversation.score = score;
      conversation.state = "scoring";
      return conversation;
    }),
    getMetrics: jest.fn(async () => ({ firstResponseTimeSeconds: 1 })),
    advanceQuestion: jest.fn(async () => {
      conversation.currentQuestionIndex += 1;
      return conversation;
    }),
    close: jest.fn(async () => {}),
  };
}

describe("E2E full flow (in-process)", () => {
  test("webhook-like conversation goes qualifying -> booking -> reminder", async () => {
    const bookingManager = {
      getAvailableSlots: jest.fn(async () => ({
        slots: [{ index: 1, startTime: "2026-03-05T10:00:00.000Z", display: "Thu 10:00" }],
        presentationText: "1. Thu 10:00",
      })),
      parseSlotSelection: jest.fn(async () => ({ index: 1, startTime: "2026-03-05T10:00:00.000Z" })),
      createBooking: jest.fn(async () => ({
        appointmentId: "appt-1",
        scheduledAt: "2026-03-05T10:00:00.000Z",
        meetingLink: "https://meet.example/1",
      })),
      getFallbackLink: jest.fn(() => "https://fallback.example"),
    };

    const openaiClient = {
      chat: {
        completions: {
          create: jest
            .fn()
            .mockResolvedValueOnce({ choices: [{ message: { content: '{"main_challenge":"growth"}' } }] })
            .mockResolvedValueOnce({ choices: [{ message: { content: '{"timeline":"now"}' } }] })
            .mockResolvedValueOnce({ choices: [{ message: { content: '{"investment_readiness":"yes"}' } }] }),
        },
      },
    };

    const engine = new QualificationEngine({
      openaiClient,
      openaiApiKey: "key",
      company: { timezone: "UTC", owner_name: "Owner" },
      industry: "coaching",
      qualification: { max_questions: 3 },
      bookingManager,
      conversationManager: buildConversationManager(),
    });

    const first = await engine.processMessage("+1555000001", "hi", { name: "Lead" });
    expect(first.state).toBe("qualifying");

    await engine.processMessage("+1555000001", "my challenge is growth", { name: "Lead" });
    await engine.processMessage("+1555000001", "now", { name: "Lead" });
    const slotPrompt = await engine.handleScoring("+1555000001", {
      id: "conv-1",
      leadData: { name: "Lead", email: "lead@test.com" },
      qualificationData: {
        main_challenge: "growth",
        timeline: "now",
        investment_readiness: "yes",
      },
    });

    expect(slotPrompt.action).toBe("present_slots");

    const booked = await engine.handleBooking("+1555000001", "1", {
      leadData: { name: "Lead", email: "lead@test.com" },
      pendingSlots: [{ index: 1, startTime: "2026-03-05T10:00:00.000Z" }],
    });

    expect(booked.action).toBe("booked");
    expect(booked.state).toBe("reminder");
  });
});
