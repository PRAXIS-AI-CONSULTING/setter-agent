const http = require("http");

function deepClone(value) {
  if (value === undefined) {
    return undefined;
  }

  return JSON.parse(JSON.stringify(value));
}

function assertContract(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function deepMerge(baseValue, patchValue) {
  if (!isPlainObject(baseValue) || !isPlainObject(patchValue)) {
    return deepClone(patchValue === undefined ? baseValue : patchValue);
  }

  const merged = { ...deepClone(baseValue) };
  for (const [key, value] of Object.entries(patchValue)) {
    merged[key] = deepMerge(baseValue[key], value);
  }

  return merged;
}

const existingTenant = {
  id: "tenant-ops-001",
  slug: "acme-dental",
  name: "Acme Dental",
  status: "active",
  config: {
    company: {
      name: "Acme Dental",
      industry: "dental",
      timezone: "America/Santiago",
    },
    messaging: {
      whatsapp_provider: "meta",
      default_country_code: "56",
    },
    booking: {
      provider: "calendly",
      slot_presentation: {
        timezone: "America/Santiago",
        max_slots: 5,
      },
      fallback_link: "https://calendly.com/acme-dental/new-patient-consult",
    },
    crm: {
      provider: "hubspot",
      pipeline: "new-patients",
    },
    lead_sources: {
      landing_page: {
        enabled: true,
      },
    },
    notifications: {
      hot_lead_alert: {
        enabled: true,
      },
      daily_summary: {
        enabled: true,
        time: "19:00",
      },
    },
  },
  secrets: {
    form_webhook_secret: "existing-form-secret",
    whatsapp_api_key: "existing-whatsapp-api-key",
    whatsapp_phone_number_id: "existing-phone-id",
    hubspot_api_key: "existing-hubspot-key",
    openai_api_key: "existing-openai-key",
  },
};

const createPayload = {
  slug: "coastal-dental",
  name: "Coastal Dental",
  config: {
    company: {
      name: "Coastal Dental",
      industry: "dental",
      timezone: "America/Santiago",
    },
    messaging: {
      whatsapp_provider: "meta",
      default_country_code: "56",
    },
    booking: {
      provider: "calendly",
      slot_presentation: {
        timezone: "America/Santiago",
        max_slots: 5,
      },
    },
    crm: {
      provider: "hubspot",
    },
    lead_sources: {
      landing_page: {
        enabled: true,
      },
    },
  },
  secrets: {
    form_webhook_secret: "new-form-secret",
    whatsapp_api_key: "new-whatsapp-api-key",
    whatsapp_phone_number_id: "new-phone-id",
    hubspot_api_key: "new-hubspot-key",
  },
};

const updatePatch = {
  slug: "acme-dental-priority",
  name: "Acme Dental Priority",
  config: {
    company: {
      name: "Acme Dental Priority",
    },
    crm: {
      provider: "hubspot",
      pipeline: "priority-smiles",
    },
    notifications: {
      daily_summary: {
        time: "18:30",
      },
    },
  },
  secrets: {
    form_webhook_secret: "rotated-form-secret",
  },
};

const mergedUpdatePayload = {
  name: updatePatch.name,
  slug: updatePatch.slug,
  status: existingTenant.status,
  config: deepMerge(existingTenant.config, updatePatch.config),
  secrets: deepMerge(existingTenant.secrets, updatePatch.secrets),
};

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];

    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      if (chunks.length === 0) {
        resolve(undefined);
        return;
      }

      const raw = Buffer.concat(chunks).toString("utf8");
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function json(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": "application/json" });
  res.end(JSON.stringify(payload));
}

async function startSupportPackAdminApi(options = {}) {
  const fixture = {
    existingTenant: deepClone(options.existingTenant || existingTenant),
    createPayload: deepClone(options.createPayload || createPayload),
    updatePatch: deepClone(options.updatePatch || updatePatch),
  };

  const state = {
    requests: [],
    createdTenants: [],
    currentTenant: deepClone(fixture.existingTenant),
  };

  const server = http.createServer(async (req, res) => {
    let body;
    try {
      body = await readRequestBody(req);
    } catch (error) {
      json(res, 400, { error: `Invalid JSON: ${error.message}` });
      return;
    }

    state.requests.push({
      method: req.method,
      url: req.url,
      headers: deepClone(req.headers),
      body: deepClone(body),
    });

    if (req.method === "POST" && req.url === "/admin/tenants") {
      const createdTenant = {
        id: "tenant-created-002",
        status: "active",
        ...deepClone(body),
      };
      state.createdTenants.push(createdTenant);
      json(res, 201, createdTenant);
      return;
    }

    if (
      req.method === "GET" &&
      req.url === `/admin/tenants/${fixture.existingTenant.id}`
    ) {
      json(res, 200, state.currentTenant);
      return;
    }

    if (
      req.method === "PUT" &&
      req.url === `/admin/tenants/${fixture.existingTenant.id}`
    ) {
      state.currentTenant = {
        ...state.currentTenant,
        ...deepClone(body),
        config: deepClone(body?.config || state.currentTenant.config),
        secrets: deepClone(body?.secrets || state.currentTenant.secrets),
      };
      json(res, 200, state.currentTenant);
      return;
    }

    if (
      req.method === "DELETE" &&
      req.url === `/admin/tenants/${fixture.existingTenant.id}`
    ) {
      state.currentTenant = {
        ...state.currentTenant,
        status: "disabled",
      };
      json(res, 200, {
        message: "Tenant deactivated",
        tenant: state.currentTenant,
      });
      return;
    }

    json(res, 404, { error: `No mock route for ${req.method} ${req.url}` });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    fixture,
    state,
    async close() {
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

module.exports = {
  assertContract,
  deepClone,
  deepMerge,
  existingTenant,
  createPayload,
  updatePatch,
  mergedUpdatePayload,
  startSupportPackAdminApi,
};
