const axios = require("axios");

class GoHighLevelClient {
  constructor({ apiKey, locationId, baseUrl } = {}) {
    this.apiKey = apiKey || process.env.GHL_API_KEY;
    this.locationId = locationId || process.env.GHL_LOCATION_ID;
    this.baseUrl = baseUrl || "https://services.leadconnectorhq.com";
    this.versionHeader = "2021-07-28";
  }

  get isConfigured() {
    return Boolean(this.apiKey && this.locationId);
  }

  async request(method, endpoint, { params, data } = {}) {
    if (!this.apiKey) {
      return { success: false, data: null, error: "GHL API key is not configured" };
    }

    try {
      const response = await axios({
        method,
        baseURL: this.baseUrl,
        url: endpoint,
        params,
        data,
        timeout: 15000,
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          Version: this.versionHeader,
          "Content-Type": "application/json",
        },
      });

      return { success: true, data: response.data, error: null };
    } catch (error) {
      console.error(`[GoHighLevel] ${method} ${endpoint} failed:`, error.message);
      return {
        success: false,
        data: null,
        error: error.response?.data?.message || error.message,
      };
    }
  }

  extractResult(response, entityKey) {
    if (!response.success) return null;
    if (entityKey && response.data?.[entityKey]) return response.data[entityKey];
    return response.data;
  }

  async createContact(contactData = {}) {
    const response = await this.request("POST", "/contacts/", {
      data: {
        ...contactData,
        locationId: contactData.locationId || this.locationId,
      },
    });
    return this.extractResult(response, "contact") || response;
  }

  async updateContact(contactId, contactData = {}) {
    const response = await this.request("PUT", `/contacts/${contactId}`, {
      data: contactData,
    });
    return this.extractResult(response, "contact") || response;
  }

  async findContact(email, phone) {
    const query = phone || email;
    if (!query) return null;

    const response = await this.request("GET", "/contacts/search", {
      params: {
        query,
        locationId: this.locationId,
      },
    });

    const result = this.extractResult(response);
    if (!result) return null;
    const contacts = result.contacts || result.data || [];
    return contacts[0] || null;
  }

  async upsertContact(contactData = {}) {
    const existing = await this.findContact(contactData.email, contactData.phone);
    if (existing?.id) {
      const updated = await this.updateContact(existing.id, contactData);
      return updated?.contact || updated?.data || { id: existing.id, ...contactData };
    }

    const created = await this.createContact(contactData);
    return created?.contact || created?.data || created;
  }

  async addTags(contactId, tags = []) {
    const response = await this.request("POST", `/contacts/${contactId}/tags`, {
      data: { tags },
    });
    return this.extractResult(response) || response;
  }

  async removeTags(contactId, tags = []) {
    const response = await this.request("DELETE", `/contacts/${contactId}/tags`, {
      data: { tags },
    });
    return this.extractResult(response) || response;
  }

  async createOpportunity(opportunityData = {}) {
    const response = await this.request("POST", "/opportunities/", {
      data: {
        ...opportunityData,
        locationId: opportunityData.locationId || this.locationId,
      },
    });
    return this.extractResult(response, "opportunity") || response;
  }

  async updateOpportunity(opportunityId, data = {}) {
    const response = await this.request("PUT", `/opportunities/${opportunityId}`, {
      data,
    });
    return this.extractResult(response, "opportunity") || response;
  }

  async updateOpportunityStage(opportunityId, stageId) {
    return this.updateOpportunity(opportunityId, { pipelineStageId: stageId });
  }

  async addNote(contactId, body) {
    const response = await this.request("POST", `/contacts/${contactId}/notes`, {
      data: { body },
    });
    return this.extractResult(response) || response;
  }

  async addActivity(contactId, activityData = {}) {
    const response = await this.request("POST", `/contacts/${contactId}/tasks`, {
      data: activityData,
    });
    return this.extractResult(response) || response;
  }

  async getCustomFields() {
    const response = await this.request("GET", `/locations/${this.locationId}/customFields`);
    return this.extractResult(response) || response;
  }
}

module.exports = GoHighLevelClient;
