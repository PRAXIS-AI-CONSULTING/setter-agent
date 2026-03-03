const mockZset = [];
const mockEntries = new Map();

jest.mock("ioredis", () => {
  return jest.fn().mockImplementation(() => ({
    zadd: jest.fn(async (_key, score, member) => {
      mockZset.push({ score: Number(score), member });
      return 1;
    }),
    zrangebyscore: jest.fn(async (_key, _min, max, _limitStr, _offset, limit) =>
      mockZset
        .filter((item) => item.score <= Number(max))
        .slice(0, Number(limit) || 50)
        .map((item) => item.member),
    ),
    zrem: jest.fn(async (_key, ...members) => {
      for (const member of members) {
        const idx = mockZset.findIndex((item) => item.member === member);
        if (idx >= 0) mockZset.splice(idx, 1);
      }
      return members.length;
    }),
    zrange: jest.fn(async () => mockZset.map((item) => item.member)),
    multi: jest.fn(() => {
      const cmds = [];
      const pipeline = {
        zrem: jest.fn((...args) => { cmds.push(["zrem", ...args]); return pipeline; }),
        zadd: jest.fn((...args) => { cmds.push(["zadd", ...args]); return pipeline; }),
        exec: jest.fn(async () => {
          for (const cmd of cmds) {
            if (cmd[0] === "zrem") {
              const idx = mockZset.findIndex((item) => item.member === cmd[2]);
              if (idx >= 0) mockZset.splice(idx, 1);
            } else if (cmd[0] === "zadd") {
              mockZset.push({ score: Number(cmd[2]), member: cmd[3] });
            }
          }
          return cmds.map(() => [null, "OK"]);
        }),
      };
      return pipeline;
    }),
    quit: jest.fn(async () => {}),
  }));
});

jest.mock("../src/lib/supabase", () => ({
  getSupabase: () => ({
    from: () => ({
      insert: (payload) => ({
        select: () => ({
          single: async () => {
            const id = `n-${Date.now()}`;
            mockEntries.set(id, { id, ...payload });
            return { data: { id } };
          },
        }),
      }),
      select: () => ({
        eq: (field, value) => ({
          single: async () => ({ data: mockEntries.get(value) || null }),
        }),
      }),
      update: (payload) => ({
        eq: (field, value) => {
          const previous = mockEntries.get(value) || {};
          mockEntries.set(value, { ...previous, ...payload });
          return Promise.resolve({});
        },
      }),
    }),
  }),
}));

const NurtureEngine = require("../src/workflows/nurture-engine");

describe("NurtureEngine", () => {
  beforeEach(() => {
    mockZset.length = 0;
    mockEntries.clear();
  });

  test("startSequence creates queue entry", async () => {
    const engine = new NurtureEngine({
      tenantId: "tenant-1",
      messagingClient: { sendText: jest.fn(async () => {}) },
      nurtureConfig: {
        sequences: {
          warm: [{ delay_hours: 0, message: "step1" }],
        },
      },
    });

    const id = await engine.startSequence("+123", "warm", "conv-1");
    expect(id).toBeTruthy();
    expect(mockZset.length).toBe(1);
  });

  test("pollAndSend sends and completes sequence", async () => {
    const sendText = jest.fn(async () => {});
    const engine = new NurtureEngine({
      tenantId: "tenant-1",
      messagingClient: { sendText },
      nurtureConfig: {
        requalify_after_sequence: false,
        sequences: {
          warm: [{ delay_hours: 0, message: "hello {{name}}" }],
        },
      },
      conversationManager: {
        getConversation: jest.fn(async () => ({ leadData: { name: "Lead" } })),
      },
    });

    const id = await engine.startSequence("+123", "warm", "conv-1");
    const row = mockZset.find((item) => JSON.parse(item.member).nurtureEntryId === id);
    row.score = Date.now() - 1;

    await engine.pollAndSend();

    expect(sendText).toHaveBeenCalled();
    expect(mockZset.length).toBe(0);
  });

  test("multi-step sequence uses atomic pipeline for zrem+zadd", async () => {
    const sendText = jest.fn(async () => {});
    const engine = new NurtureEngine({
      tenantId: "tenant-1",
      messagingClient: { sendText },
      nurtureConfig: {
        requalify_after_sequence: false,
        sequences: {
          warm: [
            { delay_hours: 0, message: "step 1" },
            { delay_hours: 1, message: "step 2" },
          ],
        },
      },
      conversationManager: {
        getConversation: jest.fn(async () => ({ leadData: { name: "Lead" } })),
      },
    });

    const id = await engine.startSequence("+321", "warm", "conv-2");
    const row = mockZset.find((item) => JSON.parse(item.member).nurtureEntryId === id);
    row.score = Date.now() - 1;

    await engine.pollAndSend();

    expect(sendText).toHaveBeenCalledTimes(1);
    // Step advanced: should have re-enqueued for step 2
    expect(mockZset.length).toBe(1);
    const next = JSON.parse(mockZset[0].member);
    expect(next.currentStep).toBe(1);
  });

  test("batch size is configurable via constructor", () => {
    const engine = new NurtureEngine({
      tenantId: "tenant-1",
      nurtureConfig: { batch_size: 100 },
    });
    expect(engine.batchSize).toBe(100);
  });

  test("batch size defaults to 50", () => {
    const engine = new NurtureEngine({ tenantId: "tenant-1" });
    expect(engine.batchSize).toBe(50);
  });

  test("batch size respects NURTURE_BATCH_SIZE env var", () => {
    process.env.NURTURE_BATCH_SIZE = "75";
    const engine = new NurtureEngine({ tenantId: "tenant-1" });
    expect(engine.batchSize).toBe(75);
    delete process.env.NURTURE_BATCH_SIZE;
  });
});
