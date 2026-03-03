const QualificationEngine = require("../src/workflows/qualification-engine");

function buildConversationManager() {
  const conversation = {
    id: "conv-1",
    state: "scoring",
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
    advanceQuestion: jest.fn(async () => conversation),
    close: jest.fn(async () => {}),
  };
}

describe("Error scenarios", () => {
  test("calendar API error falls back to booking link", async () => {
    const bookingManager = {
      getAvailableSlots: jest.fn(async () => {
        throw new Error("calendar down");
      }),
      getFallbackLink: jest.fn(() => "https://fallback.example"),
    };

    const engine = new QualificationEngine({
      openaiApiKey: "key",
      industry: "coaching",
      bookingManager,
      qualification: { max_questions: 0 },
      conversationManager: buildConversationManager(),
    });

    const response = await engine.handleScoring("+1", {
      qualificationData: { timeline: "now", investment_readiness: "yes" },
      leadData: { name: "Lead" },
      id: "conv-1",
    });

    expect(response.action).toBe("fallback_link");
    expect(response.text).toContain("https://fallback.example");
  });

  test("booking creation failure falls back to link", async () => {
    const bookingManager = {
      parseSlotSelection: jest.fn(async () => ({ index: 1, startTime: "2026-03-05T10:00:00.000Z" })),
      createBooking: jest.fn(async () => {
        throw new Error("booking failed");
      }),
      getFallbackLink: jest.fn(() => "https://fallback.example"),
    };

    const engine = new QualificationEngine({
      openaiApiKey: "key",
      industry: "coaching",
      bookingManager,
      conversationManager: buildConversationManager(),
    });

    const response = await engine.handleBooking("+1", "1", {
      pendingSlots: [{ index: 1, startTime: "2026-03-05T10:00:00.000Z" }],
      leadData: { name: "Lead", email: "lead@test.com" },
    });

    expect(response.action).toBe("fallback_link");
  });
});
