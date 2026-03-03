/**
 * Pipedrive CRM Integration
 * Keeps API calls small and predictable with fallback-safe error handling
 */

const axios = require("axios");

class PipedriveClient {
  constructor(config = {}) {
    this.apiToken =
      config.apiKey || config.apiToken || process.env.PIPEDRIVE_API_KEY;
    this.domain =
      config.domain || process.env.PIPEDRIVE_DOMAIN || "api.pipedrive.com";
    this.baseUrl = `https://${this.domain}/api/v1`;
  }

  get isConfigured() {
    return Boolean(this.apiToken);
  }

  async request(method, endpoint, data = {}, params = {}) {
    if (!this.isConfigured) {
      return { success: false, error: "Pipedrive API token is not configured" };
    }

    try {
      const response = await axios({
        method,
        url: `${this.baseUrl}${endpoint}`,
        data,
        params: { api_token: this.apiToken, ...params },
      });

      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      console.error(
        "Pipedrive API error:",
        error.response?.data || error.message,
      );
      return {
        success: false,
        error: error.response?.data?.error || error.message,
      };
    }
  }

  /**
   * Create a person in Pipedrive
   * @param {object} personData
   * @param {object} fieldMappings
   * @returns {Promise<object>}
   */
  async createPerson(personData, fieldMappings = {}) {
    const mapped = this.mapFields(personData, fieldMappings);
    return this.request("POST", "/persons", { ...mapped });
  }

  /**
   * Update person
   * @param {string|number} personId
   * @param {object} personData
   * @param {object} fieldMappings
   * @returns {Promise<object>}
   */
  async updatePerson(personId, personData, fieldMappings = {}) {
    if (!personId) {
      return { success: false, error: "personId is required" };
    }

    const mapped = this.mapFields(personData, fieldMappings);
    return this.request("PUT", `/persons/${personId}`, mapped);
  }

  /**
   * Create a deal for a person
   * @param {string|number} personId
   * @param {object} dealData
   * @returns {Promise<object>}
   */
  async createDeal(personId, dealData = {}) {
    if (!personId) {
      return { success: false, error: "personId is required" };
    }

    const payload = {
      ...dealData,
      person_id: personId,
    };

    const response = await this.request("POST", "/deals", payload);
    if (!response.success) return response;

    return {
      ...response,
      dealId: response.data?.data?.id,
    };
  }

  /**
   * Add a note to person or deal
   * @param {string|number} entityId
   * @param {string} note
   * @param {'person'|'deal'} entityType
   * @returns {Promise<object>}
   */
  async addNote(entityId, note, entityType = "person") {
    if (!entityId || !note) {
      return { success: false, error: "entityId and note are required" };
    }

    const payload = {
      content: note,
      [entityType === "deal" ? "deal_id" : "person_id"]: entityId,
    };

    return this.request("POST", "/notes", payload);
  }

  /**
   * Find person by email or phone
   * @param {string} email
   * @param {string} phone
   * @returns {Promise<object|null>}
   */
  async findPerson(email, phone) {
    if (!email && !phone) {
      return null;
    }

    if (email) {
      const emailMatch = await this.request(
        "GET",
        "/persons/search",
        {},
        {
          term: email,
          fields: "email",
        },
      );

      const emailResult = emailMatch.success
        ? emailMatch.data?.data?.items?.[0]?.item
        : null;

      if (emailResult?.id) {
        return emailResult;
      }
    }

    if (phone) {
      const normalizedPhone = this.normalizePhone(phone);
      const phoneMatch = await this.request(
        "GET",
        "/persons/search",
        {},
        {
          term: normalizedPhone,
          fields: "phone",
        },
      );

      const phoneResult = phoneMatch.success
        ? phoneMatch.data?.data?.items?.[0]?.item
        : null;

      if (phoneResult?.id) {
        return phoneResult;
      }
    }

    return null;
  }

  /**
   * Map lead payload to Pipedrive field payload
   * @param {object} leadData
   * @param {object} mappings
   * @returns {object}
   */
  mapFields(leadData, mappings = {}) {
    const defaults = {
      name: "lead.name.full",
      email: "lead.email",
      phone: "lead.phone",
      company_name: "lead.company_name",
      website: "lead.website",
      lead_source: "metadata.source",
      lead_score: "scoring.score",
      notes: "conversation.summary",
    };

    const finalMappings = { ...defaults, ...mappings };
    const mapped = {};
    for (const [pipedriveField, dataPath] of Object.entries(finalMappings)) {
      const value = this.getNestedValue(leadData, dataPath);
      if (value === undefined || value === null || value === "") continue;
      mapped[pipedriveField] = String(value);
    }

    if (!mapped.name && this.getNestedValue(leadData, "lead.name.first")) {
      const first = this.getNestedValue(leadData, "lead.name.first") || "";
      const last = this.getNestedValue(leadData, "lead.name.last") || "";
      mapped.name = `${first} ${last}`.trim();
    }

    return mapped;
  }

  getNestedValue(obj, path) {
    if (!obj || !path) return undefined;
    return path.split(".").reduce((current, key) => current?.[key], obj);
  }

  normalizePhone(phone) {
    return phone?.replace?.(/\D/g, "");
  }
}

module.exports = PipedriveClient;
