jest.mock("../src/workflows/conversation-state", () => {
  const states = {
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

  return {
    CONVERSATION_STATES: states,
    ConversationManager: jest.fn().mockImplementation(() => {
      const conversation = {
        id: "conv-1",
        state: states.INIT,
        leadData: { name: "Juan", email: "juan@test.com" },
        qualificationData: {},
        currentQuestionIndex: 0,
        score: null,
        pendingSlots: null,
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
          conversation.state = states.SCORING;
          return conversation;
        }),
        getMetrics: jest.fn(async () => ({ firstResponseTimeSeconds: 42 })),
        close: jest.fn(async () => {}),
        advanceQuestion: jest.fn(async () => {
          conversation.currentQuestionIndex += 1;
          return conversation;
        }),
      };
    }),
  };
});

jest.mock("../src/prompts", () => ({
  getPrompt: () => ({
    systemPrompt: "prompt",
    qualificationQuestions: [
      { id: "q1", text: "Q1", extractField: "main_challenge" },
      { id: "q2", text: "Q2", extractField: "timeline" },
    ],
    scoringLogic: {
      hot: {
        matchType: "all",
        conditions: [
          { field: "timeline", operator: "contains", values: ["now", "asap"] },
          {
            field: "investment_readiness",
            operator: "contains",
            values: ["yes", "ready"],
          },
        ],
      },
      warm: {
        matchType: "any",
        conditions: [{ field: "main_challenge", operator: "exists", value: true }],
      },
      cold: { matchType: "any", conditions: [] },
    },
    responseTemplates: {
      greeting: "Hi {{lead_name}}",
      bookingOffer: "Let's book",
      bookingConfirmation: "Booked {{date}} {{time}} {{meeting_link}}",
      nurture: "Nurture {{lead_name}}",
      goodbye: "Bye",
      fallback: "fallback",
    },
  }),
}));

const QualificationEngine = require("../src/workflows/qualification-engine");

describe("QualificationEngine", () => {
  test("HOT score presents slots and books selected slot", async () => {
    const bookingManager = {
      getAvailableSlots: jest.fn(async () => ({
        slots: [
          { index: 1, startTime: "2026-03-05T10:00:00.000Z", display: "Thu at 10" },
        ],
        presentationText: "1. Thu at 10",
      })),
      parseSlotSelection: jest.fn(async () => ({
        index: 1,
        startTime: "2026-03-05T10:00:00.000Z",
      })),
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
      openaiApiKey: "test-key",
      industry: "coaching",
      company: { timezone: "UTC", owner_name: "Owner" },
      qualification: { max_questions: 3 },
      bookingManager,
    });

    const scoreResponse = await engine.handleScoring("+1", {
      id: "conv-1",
      leadData: { name: "Juan", email: "juan@test.com" },
      qualificationData: {
        timeline: "now",
        investment_readiness: "yes",
        main_challenge: "growth",
      },
    });

    expect(scoreResponse.action).toBe("present_slots");

    const bookingResponse = await engine.handleBooking("+1", "1", {
      leadData: { name: "Juan", email: "juan@test.com" },
      pendingSlots: [{ index: 1, startTime: "2026-03-05T10:00:00.000Z" }],
    });

    expect(bookingResponse.action).toBe("booked");
    expect(bookingResponse.booking.appointmentId).toBe("appt-1");
  });

  test("invalid slot selection reprompts", async () => {
    const engine = new QualificationEngine({
      openaiApiKey: "test-key",
      industry: "coaching",
      bookingManager: {
        parseSlotSelection: jest.fn(async () => null),
      },
    });

    const response = await engine.handleBooking("+1", "not sure", {
      pendingSlots: [{ index: 1, startTime: "2026-03-05T10:00:00.000Z" }],
      leadData: { name: "Juan" },
    });

    expect(response.action).toBe("reprompt_slot");
  });

  test("extractQualificationData returns empty object on GPT failure", async () => {
    const openaiClient = {
      chat: {
        completions: {
          create: jest.fn(async () => { throw new Error("API down"); }),
        },
      },
    };

    const engine = new QualificationEngine({
      openaiClient,
      openaiApiKey: "test-key",
      industry: "coaching",
    });

    const consoleSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const result = await engine.extractQualificationData("some message", {
      currentQuestionIndex: 0,
    });
    consoleSpy.mockRestore();

    expect(result).toEqual({});
  });

  test("nurture response cancels sequence and re-qualifies", async () => {
    const nurtureEngine = {
      cancelSequence: jest.fn(async () => {}),
      startSequence: jest.fn(async () => "nurture-1"),
    };

    const openaiClient = {
      chat: {
        completions: {
          create: jest.fn(async () => ({
            choices: [{ message: { content: '{"main_challenge":"x"}' } }],
          })),
        },
      },
    };

    const engine = new QualificationEngine({
      openaiClient,
      openaiApiKey: "test-key",
      industry: "coaching",
      nurtureEngine,
    });

    const response = await engine.handleNurture("+1", "I'm interested again", {
      state: "nurture",
      leadData: { name: "Juan" },
      qualificationData: {},
      currentQuestionIndex: 0,
    });

    expect(nurtureEngine.cancelSequence).toHaveBeenCalledWith("+1");
    expect(["continue_qualification", "nurture_started"]).toContain(
      response.action,
    );
  });
});
