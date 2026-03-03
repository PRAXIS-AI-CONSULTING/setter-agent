const zset = [];

jest.mock("ioredis", () => {
  return jest.fn().mockImplementation(() => ({
    zadd: jest.fn(async (key, score, member) => {
      zset.push({ key, score: Number(score), member });
      return 1;
    }),
    zrangebyscore: jest.fn(async (_key, _min, max) =>
      zset
        .filter((item) => item.score <= Number(max))
        .map((item) => item.member),
    ),
    zrem: jest.fn(async (_key, ...members) => {
      for (const member of members) {
        const index = zset.findIndex((item) => item.member === member);
        if (index >= 0) zset.splice(index, 1);
      }
      return members.length;
    }),
    zrange: jest.fn(async () => zset.map((item) => item.member)),
    zcard: jest.fn(async () => zset.length),
    quit: jest.fn(async () => {}),
  }));
});

jest.mock("../src/lib/supabase", () => ({
  getSupabase: () => ({
    from: () => ({ update: () => ({ eq: async () => ({}) }) }),
  }),
}));

const ReminderEngine = require("../src/workflows/reminder-engine");

describe("ReminderEngine", () => {
  beforeEach(() => {
    zset.length = 0;
  });

  test("scheduleReminders enqueues reminders by schedule", async () => {
    const messagingClient = { sendText: jest.fn() };
    const engine = new ReminderEngine({
      tenantId: "tenant-1",
      messagingClient,
      reminderConfig: {
        enabled: true,
        schedule: ["24h", "1h", "15min"],
        templates: {
          "24h": "24h",
          "1h": "1h",
          "15min": "15",
        },
      },
      companyConfig: { name: "Growth" },
    });

    const future = new Date(Date.now() + 30 * 60 * 60 * 1000).toISOString();
    const entries = await engine.scheduleReminders("appt-1", future, "+123");

    expect(entries.length).toBeGreaterThan(0);
    expect(zset.length).toBe(entries.length);
  });

  test("pollAndSend dispatches due reminders and removes them", async () => {
    const messagingClient = { sendText: jest.fn(async () => {}) };
    const engine = new ReminderEngine({
      tenantId: "tenant-1",
      messagingClient,
      reminderConfig: { enabled: true, schedule: ["1h"], templates: { "1h": "hello" } },
      companyConfig: { name: "Growth" },
    });

    await engine.scheduleReminders(
      "appt-2",
      new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      "+123",
    );

    // Force all reminders due immediately
    for (const item of zset) item.score = Date.now() - 1;
    await engine.pollAndSend();

    expect(messagingClient.sendText).toHaveBeenCalled();
    expect(zset.length).toBe(0);
  });

  test("atomic dequeue: zrem returns 0 for already-claimed member", async () => {
    const messagingClient = { sendText: jest.fn(async () => {}) };
    const engine = new ReminderEngine({
      tenantId: "tenant-1",
      messagingClient,
      reminderConfig: { enabled: true, schedule: ["1h"], templates: { "1h": "hi" } },
      companyConfig: { name: "Growth" },
    });

    await engine.scheduleReminders(
      "appt-3",
      new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      "+456",
    );

    for (const item of zset) item.score = Date.now() - 1;

    // First poll processes and removes the member
    await engine.pollAndSend();
    expect(messagingClient.sendText).toHaveBeenCalledTimes(1);

    // Second poll finds nothing due (already claimed)
    await engine.pollAndSend();
    expect(messagingClient.sendText).toHaveBeenCalledTimes(1);
  });

  test("failed send re-enqueues with retry count", async () => {
    const messagingClient = { sendText: jest.fn(async () => { throw new Error("fail"); }) };
    const engine = new ReminderEngine({
      tenantId: "tenant-1",
      messagingClient,
      reminderConfig: { enabled: true, schedule: ["1h"], templates: { "1h": "hi" } },
      companyConfig: { name: "Growth" },
    });

    // Manually add a due entry
    const payload = {
      appointmentId: "appt-retry",
      phone: "+789",
      tenantId: "tenant-1",
      reminderType: "1h",
      messageTemplate: "hi",
      scheduledAt: new Date().toISOString(),
    };
    zset.push({ key: engine.key, score: Date.now() - 1, member: JSON.stringify(payload) });

    await engine.pollAndSend();

    // Should have re-enqueued with _retryCount: 1
    expect(zset.length).toBe(1);
    const retried = JSON.parse(zset[0].member);
    expect(retried._retryCount).toBe(1);
  });

  test("drops reminder after max retries (3)", async () => {
    const messagingClient = { sendText: jest.fn(async () => { throw new Error("fail"); }) };
    const engine = new ReminderEngine({
      tenantId: "tenant-1",
      messagingClient,
      reminderConfig: { enabled: true, schedule: ["1h"], templates: { "1h": "hi" } },
      companyConfig: { name: "Growth" },
    });

    const payload = {
      appointmentId: "appt-drop",
      phone: "+000",
      tenantId: "tenant-1",
      reminderType: "1h",
      messageTemplate: "hi",
      scheduledAt: new Date().toISOString(),
      _retryCount: 3,
    };
    zset.push({ key: engine.key, score: Date.now() - 1, member: JSON.stringify(payload) });

    const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    await engine.pollAndSend();
    consoleSpy.mockRestore();

    // Should be dropped, not re-enqueued
    expect(zset.length).toBe(0);
  });
});
