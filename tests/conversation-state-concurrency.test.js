jest.mock("ioredis", () => {
  const store = new Map();
  return jest.fn().mockImplementation(() => ({
    get: jest.fn(async (key) => store.get(key) || null),
    setex: jest.fn(async (key, _ttl, value) => { store.set(key, value); }),
    del: jest.fn(async (key) => store.delete(key)),
    sadd: jest.fn(async () => 1),
    expire: jest.fn(async () => 1),
    smembers: jest.fn(async () => []),
    scan: jest.fn(async () => ["0", []]),
    watch: jest.fn(async () => "OK"),
    unwatch: jest.fn(async () => "OK"),
    multi: jest.fn(() => {
      const commands = [];
      const pipeline = {
        setex: jest.fn((...args) => { commands.push(["setex", ...args]); return pipeline; }),
        sadd: jest.fn((...args) => { commands.push(["sadd", ...args]); return pipeline; }),
        expire: jest.fn((...args) => { commands.push(["expire", ...args]); return pipeline; }),
        exec: jest.fn(async () => {
          // Execute the setex command to actually store the value
          for (const cmd of commands) {
            if (cmd[0] === "setex") {
              store.set(cmd[1], cmd[3]);
            }
          }
          return commands.map(() => [null, "OK"]);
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
      upsert: async () => ({ error: null }),
      insert: async () => ({ error: null }),
    }),
  }),
}));

const { ConversationManager } = require("../src/workflows/conversation-state");

describe("Conversation state concurrency", () => {
  let manager;

  beforeEach(() => {
    manager = new ConversationManager({ tenantId: "test-concurrent" });
  });

  afterEach(async () => {
    await manager.close();
  });

  test("new conversation has version field", async () => {
    const conv = await manager.createConversation("+123");
    expect(conv.version).toBeDefined();
    expect(typeof conv.version).toBe("number");
  });

  test("version increments on save", async () => {
    const conv = await manager.createConversation("+123");
    const initialVersion = conv.version;

    await manager.addMessage("+123", "user", "hello");
    const updated = await manager.getConversation("+123");
    expect(updated.version).toBeGreaterThan(initialVersion);
  });

  test("messages are trimmed to MAX_MESSAGES (50)", async () => {
    await manager.createConversation("+555");

    // Add 60 messages
    for (let i = 0; i < 60; i++) {
      await manager.addMessage("+555", "user", `message ${i}`);
    }

    const result = await manager.getConversation("+555");
    expect(result.messages.length).toBeLessThanOrEqual(50);
    // Last message should be the most recent
    expect(result.messages[result.messages.length - 1].content).toBe("message 59");
  });

  test("retryAsync retries on failure with backoff", async () => {
    jest.useFakeTimers();
    let attempts = 0;

    const fn = jest.fn(() => {
      attempts++;
      if (attempts < 3) return Promise.reject(new Error("fail"));
      return Promise.resolve();
    });

    manager.retryAsync(fn, "test-op", 3);

    // First attempt immediate
    await Promise.resolve();
    expect(fn).toHaveBeenCalledTimes(1);

    // After 1s delay, second attempt
    jest.advanceTimersByTime(1000);
    await Promise.resolve();
    await Promise.resolve();
    expect(fn).toHaveBeenCalledTimes(2);

    // After 2s delay, third attempt
    jest.advanceTimersByTime(2000);
    await Promise.resolve();
    await Promise.resolve();
    expect(fn).toHaveBeenCalledTimes(3);

    jest.useRealTimers();
  });
});
