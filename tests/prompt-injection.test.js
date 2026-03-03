jest.mock("ioredis", () => jest.fn().mockImplementation(() => ({ quit: jest.fn() })));

describe("Prompt injection safety", () => {
  test("compileTemplate uses replaceAll (no RegExp injection)", () => {
    const ReminderEngine = require("../src/workflows/reminder-engine");

    const engine = new ReminderEngine({
      reminderConfig: {},
      companyConfig: {},
    });

    // These characters would break RegExp but replaceAll handles them fine
    const result = engine.compileTemplate("Hello {{name}}, welcome to {{company_name}}", {
      name: "Test.User+Special$^",
      company_name: "Company (Inc.)",
    });

    expect(result).toBe("Hello Test.User+Special$^, welcome to Company (Inc.)");
  });

  test("HTML escaping prevents XSS in email templates", () => {
    const AlertsService = require("../src/workflows/alerts");
    const alerts = new AlertsService({});

    const escaped = alerts.escapeHtml('<script>alert("xss")</script>');
    expect(escaped).not.toContain("<script>");
    expect(escaped).toContain("&lt;script&gt;");

    const escaped2 = alerts.escapeHtml('Test & "quotes" & \'apostrophes\'');
    expect(escaped2).toContain("&amp;");
    expect(escaped2).toContain("&quot;");
    expect(escaped2).toContain("&#39;");
  });

  test("buildTemplate escapes title and body", () => {
    const AlertsService = require("../src/workflows/alerts");
    const alerts = new AlertsService({});

    const html = alerts.buildTemplate("#000", '<img onerror="alert(1)">', 'Hello <b>world</b>');
    expect(html).not.toContain('<img onerror');
    expect(html).not.toContain('<b>world</b>');
    expect(html).toContain("&lt;img");
    expect(html).toContain("&lt;b&gt;");
  });
});
