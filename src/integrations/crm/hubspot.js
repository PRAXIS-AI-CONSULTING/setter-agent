/**
 * HubSpot CRM Integration
 * Creates/updates contacts, deals, and logs activities
 */

const axios = require("axios");

class HubSpotClient {
  constructor(config) {
    this.apiKey = config.apiKey;
    this.portalId = config.portalId;
    this.baseUrl = "https://api.hubapi.com";
    this.headers = {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
    };
  }

  /**
   * Create or update a contact
   * @param {object} leadData - Lead data from qualification
   * @param {object} fieldMappings - Field mappings from config
   * @returns {Promise<object>}
   */
  async upsertContact(leadData, fieldMappings = {}) {
    const properties = this.mapFields(leadData, fieldMappings);

    // Try to find existing contact by email or phone
    const existingContact = await this.findContact(
      leadData.email,
      leadData.phone,
    );

    if (existingContact) {
      return this.updateContact(existingContact.id, properties);
    } else {
      return this.createContact(properties);
    }
  }

  /**
   * Create a new contact
   * @param {object} properties - HubSpot properties
   * @returns {Promise<object>}
   */
  async createContact(properties) {
    try {
      const response = await axios.post(
        `${this.baseUrl}/crm/v3/objects/contacts`,
        { properties },
        { headers: this.headers },
      );

      return {
        success: true,
        contactId: response.data.id,
        data: response.data,
      };
    } catch (error) {
      console.error(
        "HubSpot create contact error:",
        error.response?.data || error.message,
      );
      return {
        success: false,
        error: error.response?.data?.message || error.message,
      };
    }
  }

  /**
   * Update an existing contact
   * @param {string} contactId - HubSpot contact ID
   * @param {object} properties - Properties to update
   * @returns {Promise<object>}
   */
  async updateContact(contactId, properties) {
    try {
      const response = await axios.patch(
        `${this.baseUrl}/crm/v3/objects/contacts/${contactId}`,
        { properties },
        { headers: this.headers },
      );

      return {
        success: true,
        contactId: response.data.id,
        data: response.data,
      };
    } catch (error) {
      console.error(
        "HubSpot update contact error:",
        error.response?.data || error.message,
      );
      return {
        success: false,
        error: error.response?.data?.message || error.message,
      };
    }
  }

  /**
   * Find contact by email or phone
   * @param {string} email
   * @param {string} phone
   * @returns {Promise<object|null>}
   */
  async findContact(email, phone) {
    try {
      // Search by email first
      if (email) {
        const response = await axios.post(
          `${this.baseUrl}/crm/v3/objects/contacts/search`,
          {
            filterGroups: [
              {
                filters: [
                  {
                    propertyName: "email",
                    operator: "EQ",
                    value: email,
                  },
                ],
              },
            ],
          },
          { headers: this.headers },
        );

        if (response.data.results?.length > 0) {
          return response.data.results[0];
        }
      }

      // Search by phone if no email match
      if (phone) {
        const normalizedPhone = phone.replace(/\D/g, "");
        const response = await axios.post(
          `${this.baseUrl}/crm/v3/objects/contacts/search`,
          {
            filterGroups: [
              {
                filters: [
                  {
                    propertyName: "phone",
                    operator: "CONTAINS_TOKEN",
                    value: normalizedPhone.slice(-9), // Last 9 digits
                  },
                ],
              },
            ],
          },
          { headers: this.headers },
        );

        if (response.data.results?.length > 0) {
          return response.data.results[0];
        }
      }

      return null;
    } catch (error) {
      console.error(
        "HubSpot find contact error:",
        error.response?.data || error.message,
      );
      return null;
    }
  }

  /**
   * Create a deal for a contact
   * @param {string} contactId - HubSpot contact ID
   * @param {object} dealData - Deal properties
   * @returns {Promise<object>}
   */
  async createDeal(contactId, dealData) {
    try {
      // Create the deal
      const dealResponse = await axios.post(
        `${this.baseUrl}/crm/v3/objects/deals`,
        {
          properties: {
            dealname: dealData.name || "Speed-to-Lead Opportunity",
            pipeline: dealData.pipelineId || "default",
            dealstage: dealData.stage || "appointmentscheduled",
            amount: dealData.amount || "",
            closedate: dealData.closeDate || this.getDefaultCloseDate(),
          },
        },
        { headers: this.headers },
      );

      const dealId = dealResponse.data.id;

      // Associate deal with contact
      await axios.put(
        `${this.baseUrl}/crm/v3/objects/deals/${dealId}/associations/contacts/${contactId}/deal_to_contact`,
        {},
        { headers: this.headers },
      );

      return {
        success: true,
        dealId,
        data: dealResponse.data,
      };
    } catch (error) {
      console.error(
        "HubSpot create deal error:",
        error.response?.data || error.message,
      );
      return {
        success: false,
        error: error.response?.data?.message || error.message,
      };
    }
  }

  /**
   * Log a conversation/engagement
   * @param {string} contactId - HubSpot contact ID
   * @param {object} engagement - Engagement data
   * @returns {Promise<object>}
   */
  async logEngagement(contactId, engagement) {
    try {
      const response = await axios.post(
        `${this.baseUrl}/crm/v3/objects/notes`,
        {
          properties: {
            hs_timestamp: Date.now(),
            hs_note_body: engagement.body,
          },
          associations: [
            {
              to: { id: contactId },
              types: [
                {
                  associationCategory: "HUBSPOT_DEFINED",
                  associationTypeId: 202,
                },
              ], // Note to Contact
            },
          ],
        },
        { headers: this.headers },
      );

      return {
        success: true,
        engagementId: response.data.id,
        data: response.data,
      };
    } catch (error) {
      console.error(
        "HubSpot log engagement error:",
        error.response?.data || error.message,
      );
      return {
        success: false,
        error: error.response?.data?.message || error.message,
      };
    }
  }

  /**
   * Add contact to a list (for nurture sequences)
   * @param {string} contactId - HubSpot contact ID
   * @param {string} listId - HubSpot list ID
   * @returns {Promise<object>}
   */
  async addToList(contactId, listId) {
    try {
      const response = await axios.post(
        `${this.baseUrl}/contacts/v1/lists/${listId}/add`,
        { vids: [contactId] },
        { headers: this.headers },
      );

      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      console.error(
        "HubSpot add to list error:",
        error.response?.data || error.message,
      );
      return {
        success: false,
        error: error.response?.data?.message || error.message,
      };
    }
  }

  /**
   * Map lead data to HubSpot properties using field mappings
   * @param {object} leadData - Lead data
   * @param {object} mappings - Field mappings from config
   * @returns {object}
   */
  mapFields(leadData, mappings) {
    const properties = {};

    // Default mappings
    const defaultMappings = {
      firstname: "name.first",
      lastname: "name.last",
      email: "email",
      phone: "phone",
      lead_source: "source",
    };

    const finalMappings = { ...defaultMappings, ...mappings };

    for (const [hubspotField, dataPath] of Object.entries(finalMappings)) {
      const value = this.getNestedValue(leadData, dataPath);
      if (value !== undefined && value !== null && value !== "") {
        properties[hubspotField] = String(value);
      }
    }

    return properties;
  }

  /**
   * Get nested value from object using dot notation
   * @param {object} obj - Source object
   * @param {string} path - Dot-notation path
   * @returns {any}
   */
  getNestedValue(obj, path) {
    return path.split(".").reduce((current, key) => current?.[key], obj);
  }

  /**
   * Get default close date (30 days from now)
   * @returns {string} ISO date string
   */
  getDefaultCloseDate() {
    const date = new Date();
    date.setDate(date.getDate() + 30);
    return date.toISOString().split("T")[0];
  }
}

module.exports = HubSpotClient;
