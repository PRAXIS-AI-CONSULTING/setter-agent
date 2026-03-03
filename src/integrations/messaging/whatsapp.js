/**
 * WhatsApp Business API Integration
 * Supports: 360dialog, Meta Cloud API
 */

const axios = require("axios");

class WhatsAppClient {
  constructor(config) {
    this.provider = config.provider || "360dialog";
    this.apiKey = config.apiKey;
    this.phoneNumberId = config.phoneNumberId;
    this.businessAccountId = config.businessAccountId;
    this.defaultCountryCode = config.defaultCountryCode || "56";

    // Set base URL based on provider
    this.baseUrl =
      this.provider === "360dialog"
        ? "https://waba.360dialog.io/v1"
        : `https://graph.facebook.com/v18.0/${this.phoneNumberId}`;

    this.headers =
      this.provider === "360dialog"
        ? { "D360-API-KEY": this.apiKey, "Content-Type": "application/json" }
        : {
            Authorization: `Bearer ${this.apiKey}`,
            "Content-Type": "application/json",
          };
  }

  /**
   * Send a text message
   * @param {string} to - Recipient phone number (E.164 format)
   * @param {string} text - Message text
   * @returns {Promise<object>} API response
   */
  async sendText(to, text) {
    const payload = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: this.normalizePhone(to),
      type: "text",
      text: {
        preview_url: true,
        body: text,
      },
    };

    return this.send(payload);
  }

  /**
   * Send a message with quick reply buttons
   * @param {string} to - Recipient phone number
   * @param {string} text - Message text
   * @param {array} buttons - Array of button objects {id, title}
   * @returns {Promise<object>}
   */
  async sendButtons(to, text, buttons) {
    const payload = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: this.normalizePhone(to),
      type: "interactive",
      interactive: {
        type: "button",
        body: { text },
        action: {
          buttons: buttons.slice(0, 3).map((btn, i) => ({
            type: "reply",
            reply: {
              id: btn.id || `btn_${i}`,
              title: btn.title.slice(0, 20), // Max 20 chars
            },
          })),
        },
      },
    };

    return this.send(payload);
  }

  /**
   * Send a list message
   * @param {string} to - Recipient phone number
   * @param {string} text - Message body
   * @param {string} buttonText - Text on the list button
   * @param {array} sections - Array of sections with items
   * @returns {Promise<object>}
   */
  async sendList(to, text, buttonText, sections) {
    const payload = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: this.normalizePhone(to),
      type: "interactive",
      interactive: {
        type: "list",
        body: { text },
        action: {
          button: buttonText.slice(0, 20),
          sections: sections.map((section) => ({
            title: section.title,
            rows: section.items.map((item) => ({
              id: item.id,
              title: item.title.slice(0, 24),
              description: item.description?.slice(0, 72),
            })),
          })),
        },
      },
    };

    return this.send(payload);
  }

  /**
   * Send a template message (for initiating conversations)
   * @param {string} to - Recipient phone number
   * @param {string} templateName - Template name
   * @param {string} languageCode - Language code (e.g., 'es')
   * @param {array} components - Template components
   * @returns {Promise<object>}
   */
  async sendTemplate(to, templateName, languageCode = "es", components = []) {
    const payload = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: this.normalizePhone(to),
      type: "template",
      template: {
        name: templateName,
        language: { code: languageCode },
        components,
      },
    };

    return this.send(payload);
  }

  /**
   * Mark message as read
   * @param {string} messageId - WhatsApp message ID
   * @returns {Promise<object>}
   */
  async markAsRead(messageId) {
    const payload = {
      messaging_product: "whatsapp",
      status: "read",
      message_id: messageId,
    };

    return this.send(payload, "/messages");
  }

  /**
   * Send message to WhatsApp API
   * @param {object} payload - Message payload
   * @param {string} endpoint - API endpoint
   * @returns {Promise<object>}
   */
  async send(payload, endpoint = "/messages") {
    try {
      const response = await axios.post(`${this.baseUrl}${endpoint}`, payload, {
        headers: this.headers,
      });

      return {
        success: true,
        messageId: response.data.messages?.[0]?.id,
        data: response.data,
      };
    } catch (error) {
      console.error(
        "WhatsApp API Error:",
        error.response?.data || error.message,
      );
      return {
        success: false,
        error: error.response?.data?.error || error.message,
      };
    }
  }

  /**
   * Normalize phone number to E.164 format
   * @param {string} phone - Phone number
   * @returns {string} Normalized phone
   */
  normalizePhone(phone) {
    // Remove all non-digits
    let cleaned = phone.replace(/\D/g, "");

    // Add country code if missing
    if (!cleaned.startsWith(this.defaultCountryCode) && cleaned.length <= 10) {
      cleaned = this.defaultCountryCode + cleaned;
    }

    return cleaned;
  }

  /**
   * Parse incoming webhook payload
   * @param {object} body - Webhook body
   * @returns {object|null} Parsed message or null
   */
  static parseWebhook(body) {
    try {
      const entry = body.entry?.[0];
      const changes = entry?.changes?.[0];
      const value = changes?.value;

      if (!value?.messages?.[0]) {
        return null; // Status update, not a message
      }

      const message = value.messages[0];
      const contact = value.contacts?.[0];

      return {
        messageId: message.id,
        from: message.from,
        timestamp: new Date(parseInt(message.timestamp) * 1000),
        type: message.type,
        text:
          message.text?.body ||
          message.interactive?.button_reply?.title ||
          message.interactive?.list_reply?.title,
        buttonId: message.interactive?.button_reply?.id,
        listItemId: message.interactive?.list_reply?.id,
        contact: {
          name: contact?.profile?.name,
          waId: contact?.wa_id,
        },
        raw: message,
      };
    } catch (error) {
      console.error("Error parsing webhook:", error);
      return null;
    }
  }

  /**
   * Verify webhook signature (Meta Cloud API)
   * @param {string} signature - X-Hub-Signature-256 header
   * @param {string} body - Raw request body
   * @param {string} appSecret - App secret
   * @returns {boolean}
   */
  static verifySignature(signature, body, appSecret) {
    if (!signature || !appSecret || typeof body !== "string") {
      return false;
    }

    const crypto = require("crypto");
    const expectedSignature =
      "sha256=" +
      crypto.createHmac("sha256", appSecret).update(body).digest("hex");

    const signatureBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expectedSignature);
    if (signatureBuffer.length !== expectedBuffer.length) return false;

    return crypto.timingSafeEqual(signatureBuffer, expectedBuffer);
  }
}

module.exports = WhatsAppClient;
