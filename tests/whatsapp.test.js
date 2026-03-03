const WhatsAppClient = require("../src/integrations/messaging/whatsapp");

describe("WhatsApp integration", () => {
  test("parses standard text webhook payload", () => {
    const payload = {
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  {
                    id: "msg_123",
                    from: "56911111111",
                    timestamp: "1700000000",
                    type: "text",
                    text: { body: "Hola, tengo una consulta" },
                  },
                ],
                contacts: [
                  {
                    profile: { name: "Juan Pérez" },
                    wa_id: "56911111111",
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const message = WhatsAppClient.parseWebhook(payload);

    expect(message).toMatchObject({
      messageId: "msg_123",
      from: "56911111111",
      text: "Hola, tengo una consulta",
      contact: {
        name: "Juan Pérez",
        waId: "56911111111",
      },
    });
  });

  test("normalizePhone adds default country code (56) for short numbers", () => {
    const client = new WhatsAppClient({ apiKey: "k", phoneNumberId: "p" });
    expect(client.normalizePhone("912345678")).toBe("56912345678");
    // Already has country code
    expect(client.normalizePhone("56912345678")).toBe("56912345678");
  });

  test("normalizePhone supports custom country code", () => {
    const client = new WhatsAppClient({ apiKey: "k", phoneNumberId: "p", defaultCountryCode: "1" });
    expect(client.normalizePhone("5551234567")).toBe("15551234567");
    // Already has country code
    expect(client.normalizePhone("15551234567")).toBe("15551234567");
  });

  test("normalizePhone handles numbers longer than 10 digits without prepending", () => {
    const client = new WhatsAppClient({ apiKey: "k", phoneNumberId: "p", defaultCountryCode: "44" });
    // 12 digits - already has country code, don't prepend
    expect(client.normalizePhone("447911123456")).toBe("447911123456");
  });

  test("parses interactive reply as text fallback", () => {
    const payload = {
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  {
                    id: "msg_2",
                    from: "56922222222",
                    timestamp: "1700000001",
                    type: "interactive",
                    interactive: {
                      button_reply: { title: "Sí, quiero agendar", id: "book" },
                    },
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const message = WhatsAppClient.parseWebhook(payload);
    expect(message.text).toBe("Sí, quiero agendar");
  });
});
