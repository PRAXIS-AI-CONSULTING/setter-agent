/**
 * Twilio SMS/MMS Integration
 */

const axios = require("axios");
const crypto = require("crypto");
const querystring = require("querystring");

class TwilioClient {
  constructor(config = {}) {
    this.accountSid = config.accountSid || process.env.TWILIO_ACCOUNT_SID;
    this.authToken = config.authToken || process.env.TWILIO_AUTH_TOKEN;
    this.from =
      config.from || config.phoneNumber || process.env.TWILIO_PHONE_NUMBER;
    this.baseUrl = `https://api.twilio.com/2010-04-01/Accounts/${this.accountSid}`;
  }

  get isConfigured() {
    return Boolean(this.accountSid && this.authToken && this.from);
  }

  /**
   * Send plain SMS
   * @param {string} to - Recipient phone number
   * @param {string} body - Message text
   * @param {object} options - Optional options
   * @param {string[]} options.mediaUrls - Optional MMS media URLs
   * @returns {Promise<object>}
   */
  async sendSMS(to, body, options = {}) {
    return this.send(to, body, {
      mediaUrls: options.mediaUrls || [],
    });
  }

  /**
   * Send MMS with optional media
   * @param {string} to
   * @param {string} body
   * @param {string[]} mediaUrls
   * @returns {Promise<object>}
   */
  async sendMMS(to, body, mediaUrls = []) {
    return this.send(to, body, { mediaUrls });
  }

  /**
   * Send SMS/MMS message via Twilio REST API
   * @param {string} to
   * @param {string} body
   * @param {object} options
   * @returns {Promise<object>}
   */
  async send(to, body, options = {}) {
    if (!this.isConfigured) {
      return { success: false, error: "Twilio credentials are not configured" };
    }

    const mediaUrls = options.mediaUrls || [];
    const payload = {
      From: this.from,
      To: this.normalizePhone(to),
      Body: body,
    };
    const validMediaUrls = mediaUrls.filter(Boolean);
    if (validMediaUrls.length > 0) {
      payload.MediaUrl = validMediaUrls;
    }

    try {
      const response = await axios.post(
        `${this.baseUrl}/Messages.json`,
        querystring.stringify(payload),
        {
          auth: {
            username: this.accountSid,
            password: this.authToken,
          },
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
        },
      );

      return {
        success: true,
        messageId: response.data.sid,
        data: response.data,
      };
    } catch (error) {
      console.error(
        "Twilio send error:",
        error.response?.data || error.message,
      );
      return {
        success: false,
        error: error.response?.data || error.message,
      };
    }
  }

  /**
   * Parse incoming Twilio webhook payload
   * Supports both form and json payload formats
   * @param {object} body
   * @returns {object|null}
   */
  static parseWebhook(body = {}) {
    if (!body || (!body.Body && !body.body)) return null;

    const text = body.Body || body.body || "";
    const from = body.From || body.from;
    const to = body.To || body.to;

    if (!from || !text) return null;

    const numMedia = parseInt(body.NumMedia || body.num_media, 10) || 0;
    const mediaUrls = [];
    for (let i = 0; i < numMedia; i += 1) {
      const media = body[`MediaUrl${i}`] || body[`media_url_${i}`];
      if (media) mediaUrls.push(media);
    }

    return {
      messageId: body.MessageSid || body.message_sid || body.messageId,
      from,
      to,
      text,
      numMedia,
      mediaUrls,
      raw: body,
    };
  }

  /**
   * Verify Twilio request signature (optional hardening)
   * @param {string} signature - X-Twilio-Signature header
   * @param {string} url - Full request URL
   * @param {object|string} payload
   * @param {string} authToken
   * @returns {boolean}
   */
  static verifySignature(signature, url, payload, authToken) {
    if (!signature || !authToken || !url) return false;

    const payloadString =
      typeof payload === "string"
        ? payload
        : Object.keys(payload)
            .sort()
            .map((key) => `${key}${payload[key]}`)
            .join("");

    const expected = crypto
      .createHmac("sha1", authToken)
      .update(`${url}${payloadString}`)
      .digest("base64");

    const signatureBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expected);
    if (signatureBuffer.length !== expectedBuffer.length) return false;
    return crypto.timingSafeEqual(signatureBuffer, expectedBuffer);
  }

  normalizePhone(phone) {
    if (!phone) return phone;
    const digits = phone.replace(/\D/g, "");
    if (!digits) return phone;
    return `+${digits}`;
  }
}

module.exports = TwilioClient;
