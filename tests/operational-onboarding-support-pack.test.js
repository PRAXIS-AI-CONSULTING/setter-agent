const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const {
  assertContract,
  createPayload,
  existingTenant,
  mergedUpdatePayload,
  startSupportPackAdminApi,
  updatePatch,
} = require("./helpers/onboarding-support-fixtures");

const execFileAsync = promisify(execFile);

const repoRoot = path.resolve(__dirname, "..");
const helperPath = path.join(repoRoot, "scripts/admin/manage-tenant.js");
const payloadDir = path.join(repoRoot, "docs/internal/payloads");

const payloadContracts = [
  {
    relativePath: "docs/internal/payloads/tenant-golden-path.json",
    expectedIndustry: null,
  },
  {
    relativePath: "docs/internal/payloads/tenant-dental.json",
    expectedIndustry: "dental",
  },
  {
    relativePath: "docs/internal/payloads/tenant-med_spa.json",
    expectedIndustry: "med_spa",
  },
  {
    relativePath: "docs/internal/payloads/tenant-real_estate.json",
    expectedIndustry: "real_estate",
  },
];

const deprecatedIndustryValues = new Set([
  "coaching",
  "consulting",
  "agency",
  "high_ticket",
  "generic",
]);

const docContracts = [
  {
    relativePath: "README.md",
    checks: [
      {
        label: "internal onboarding checklist link",
        pattern: /docs\/internal-onboarding-checklist\.md/i,
      },
      {
        label: "internal ops runbook link",
        pattern: /docs\/internal-ops-runbook\.md/i,
      },
      {
        label: "internal troubleshooting matrix link",
        pattern: /docs\/internal-troubleshooting-matrix\.md/i,
      },
      {
        label: "admin helper path",
        pattern: /scripts\/admin\/manage-tenant\.js/i,
      },
      {
        label: "golden-path payload starter",
        pattern: /tenant-golden-path\.json/i,
      },
      {
        label: "dental payload starter",
        pattern: /tenant-dental\.json/i,
      },
      {
        label: "med spa payload starter",
        pattern: /tenant-med_spa\.json/i,
      },
      {
        label: "real estate payload starter",
        pattern: /tenant-real_estate\.json/i,
      },
    ],
  },
  {
    relativePath: "docs/internal-onboarding-checklist.md",
    checks: [
      {
        label: "helper create command",
        pattern: /manage-tenant\.js\s+create/i,
      },
      {
        label: "sanctioned smoke helper",
        pattern: /scripts\/test-webhook\.sh/i,
      },
      {
        label: "health surface",
        pattern: /\/health/,
      },
      {
        label: "runtime diagnostics surface",
        pattern: /\/admin\/runtime\/diagnostics/,
      },
      {
        label: "full-object update warning",
        pattern: /full-object update|partial nested put/i,
      },
      {
        label: "raw tenant detail warning",
        pattern: /raw tenant detail|GET \/admin\/tenants\/:id/i,
      },
      {
        label: "active wedge names",
        pattern: /dental[\s\S]*med_spa[\s\S]*real_estate/i,
      },
    ],
  },
  {
    relativePath: "docs/internal-ops-runbook.md",
    checks: [
      {
        label: "sanctioned smoke helper",
        pattern: /scripts\/test-webhook\.sh/i,
      },
      {
        label: "health surface",
        pattern: /\/health/,
      },
      {
        label: "runtime diagnostics surface",
        pattern: /\/admin\/runtime\/diagnostics/,
      },
      {
        label: "archive-only warning",
        pattern: /archive-only/i,
      },
      {
        label: "stats endpoint warning",
        pattern: /\/admin\/tenants\/:id\/stats/,
      },
      {
        label: "raw tenant detail warning",
        pattern: /raw tenant detail|GET \/admin\/tenants\/:id/i,
      },
    ],
  },
  {
    relativePath: "docs/internal-troubleshooting-matrix.md",
    checks: [
      {
        label: "sanctioned smoke helper",
        pattern: /scripts\/test-webhook\.sh/i,
      },
      {
        label: "health surface",
        pattern: /\/health/,
      },
      {
        label: "runtime diagnostics surface",
        pattern: /\/admin\/runtime\/diagnostics/,
      },
      {
        label: "archive-only warning",
        pattern: /archive-only/i,
      },
      {
        label: "stats endpoint warning",
        pattern: /\/admin\/tenants\/:id\/stats/,
      },
      {
        label: "raw tenant detail warning",
        pattern: /raw tenant detail|GET \/admin\/tenants\/:id/i,
      },
    ],
  },
];

function writeJson(tempDir, fileName, payload) {
  const filePath = path.join(tempDir, fileName);
  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2));
  return filePath;
}

function requireFile(filePath, message) {
  assertContract(fs.existsSync(filePath), message);
}

async function runHelper(args, env, options = {}) {
  try {
    const result = await execFileAsync("node", [helperPath, ...args], {
      cwd: repoRoot,
      env: {
        ...process.env,
        ...env,
      },
      encoding: "utf8",
      timeout: options.timeout || 10000,
    });

    return {
      status: 0,
      stdout: result.stdout,
      stderr: result.stderr,
    };
  } catch (error) {
    return {
      status: typeof error.code === "number" ? error.code : 1,
      stdout: error.stdout || "",
      stderr: error.stderr || error.message || "",
    };
  }
}

function combinedOutput(result) {
  return `${result.stdout || ""}\n${result.stderr || ""}`.trim();
}

function assertSecretsMasked(output, secrets, contextLabel) {
  const secretValues = Object.values(secrets).filter(
    (value) => typeof value === "string" && value.length > 0,
  );

  for (const secretValue of secretValues) {
    assertContract(
      !output.includes(secretValue),
      `${contextLabel}: helper output must not leak raw secret value \"${secretValue}\".`,
    );
  }

  assertContract(
    /redacted|masked|\*\*\*|\[REDACTED\]/i.test(output),
    `${contextLabel}: helper output must visibly show that secret values were redacted for operators.`,
  );
}

function readJsonFixture(relativePath) {
  const absolutePath = path.join(repoRoot, relativePath);
  requireFile(
    absolutePath,
    `S02 contract: missing payload starter ${relativePath}; future tasks must ship this checked-in onboarding asset.`,
  );

  try {
    return JSON.parse(fs.readFileSync(absolutePath, "utf8"));
  } catch (error) {
    throw new Error(
      `S02 contract: ${relativePath} must be valid JSON so operators can use it without code edits (${error.message}).`,
    );
  }
}

describe("S02 operational onboarding and support pack contract", () => {
  test("helper contract: scripts/admin/manage-tenant.js exposes help, create/update/deactivate flows, redacts secrets, and emits a structured missing_env failure", async () => {
    requireFile(
      helperPath,
      "S02 contract: missing scripts/admin/manage-tenant.js; T02 must ship the operator-safe tenant helper.",
    );

    const helpResult = await runHelper(["--help"], {});
    assertContract(
      helpResult.status === 0,
      `S02 contract: helper --help must exit 0. Output: ${combinedOutput(helpResult) || "<empty>"}`,
    );
    for (const requiredPhrase of ["create", "update", "deactivate", "--dry-run"]) {
      assertContract(
        combinedOutput(helpResult).includes(requiredPhrase),
        `S02 contract: helper --help must mention ${requiredPhrase}.`,
      );
    }

    const api = await startSupportPackAdminApi();
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "onboarding-support-pack-"));

    try {
      const createPath = writeJson(tempDir, "create.json", createPayload);
      const updatePath = writeJson(tempDir, "update.json", updatePatch);

      const env = {
        ADMIN_API_BASE_URL: api.baseUrl,
        ADMIN_API_KEY: "proof-admin-key",
      };

      const createResult = await runHelper(["create", "--payload", createPath], env);
      assertContract(
        createResult.status === 0,
        `S02 contract: helper create flow must exit 0 when POST /admin/tenants succeeds. Output: ${combinedOutput(createResult) || "<empty>"}`,
      );

      const createRequest = api.state.requests.find(
        (request) => request.method === "POST" && request.url === "/admin/tenants",
      );
      assertContract(
        Boolean(createRequest),
        "S02 contract: helper create flow must POST the payload to /admin/tenants; no POST request was observed.",
      );
      expect(createRequest.body).toEqual(createPayload);
      assertSecretsMasked(
        combinedOutput(createResult),
        createPayload.secrets,
        "S02 contract (create)",
      );

      const updateResult = await runHelper(
        ["update", "--tenant-id", existingTenant.id, "--payload", updatePath],
        env,
      );
      assertContract(
        updateResult.status === 0,
        `S02 contract: helper update flow must exit 0 after a full-object PUT. Output: ${combinedOutput(updateResult) || "<empty>"}`,
      );

      const tenantGetRequestIndex = api.state.requests.findIndex(
        (request) =>
          request.method === "GET" &&
          request.url === `/admin/tenants/${existingTenant.id}`,
      );
      const updateRequestIndex = api.state.requests.findIndex(
        (request) =>
          request.method === "PUT" &&
          request.url === `/admin/tenants/${existingTenant.id}`,
      );
      assertContract(
        tenantGetRequestIndex >= 0,
        "S02 contract: helper update flow must fetch GET /admin/tenants/:id before PUT so partial nested updates do not clobber tenant config/secrets.",
      );
      assertContract(
        updateRequestIndex > tenantGetRequestIndex,
        "S02 contract: helper update flow must fetch the current tenant before issuing PUT /admin/tenants/:id.",
      );

      const updateRequest = api.state.requests[updateRequestIndex];
      assertContract(
        updateRequest.body?.config?.booking?.provider === mergedUpdatePayload.config.booking.provider,
        "S02 contract: helper update flow must resend untouched booking config during PUT, proving it performs a full-object update instead of a partial patch.",
      );
      assertContract(
        updateRequest.body?.config?.notifications?.daily_summary?.enabled ===
          mergedUpdatePayload.config.notifications.daily_summary.enabled,
        "S02 contract: helper update flow must preserve nested notifications.daily_summary.enabled when only notifications.daily_summary.time changes.",
      );
      assertContract(
        updateRequest.body?.config?.crm?.pipeline === mergedUpdatePayload.config.crm.pipeline,
        "S02 contract: helper update flow must apply the requested CRM change while still resending the rest of config.",
      );
      assertContract(
        updateRequest.body?.secrets?.whatsapp_api_key === mergedUpdatePayload.secrets.whatsapp_api_key,
        "S02 contract: helper update flow must resend untouched tenant secrets during PUT so config changes do not erase provider credentials.",
      );
      assertContract(
        updateRequest.body?.secrets?.form_webhook_secret ===
          mergedUpdatePayload.secrets.form_webhook_secret,
        "S02 contract: helper update flow must apply rotated secrets without dropping the rest of the secret object.",
      );
      assertSecretsMasked(
        combinedOutput(updateResult),
        mergedUpdatePayload.secrets,
        "S02 contract (update)",
      );

      const deactivateResult = await runHelper(
        ["deactivate", "--tenant-id", existingTenant.id],
        env,
      );
      assertContract(
        deactivateResult.status === 0,
        `S02 contract: helper deactivate flow must exit 0 when DELETE /admin/tenants/:id succeeds. Output: ${combinedOutput(deactivateResult) || "<empty>"}`,
      );

      const deactivateRequest = api.state.requests.find(
        (request) =>
          request.method === "DELETE" &&
          request.url === `/admin/tenants/${existingTenant.id}`,
      );
      assertContract(
        Boolean(deactivateRequest),
        "S02 contract: helper deactivate flow must call DELETE /admin/tenants/:id so operators can disable a tenant without editing code.",
      );

      const missingEnvResult = await runHelper(["create", "--payload", createPath], {});
      assertContract(
        missingEnvResult.status !== 0,
        "S02 contract: helper must exit non-zero when required admin env is missing so CI/operators can detect broken setup immediately.",
      );
      assertContract(
        /missing_env/i.test(combinedOutput(missingEnvResult)),
        `S02 contract: helper missing-env failure must expose a structured missing_env signal instead of forcing log spelunking. Output: ${combinedOutput(missingEnvResult) || "<empty>"}`,
      );
      assertContract(
        /ADMIN_API_BASE_URL|ADMIN_API_KEY/.test(combinedOutput(missingEnvResult)),
        `S02 contract: helper missing-env failure must name the missing env keys. Output: ${combinedOutput(missingEnvResult) || "<empty>"}`,
      );
    } finally {
      await api.close();
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  test("helper diagnostics contract: --dry-run redacts previews and structured errors cover missing files, invalid JSON, and admin HTTP failures", async () => {
    requireFile(
      helperPath,
      "S02 contract: missing scripts/admin/manage-tenant.js; T02 must ship the operator-safe tenant helper.",
    );

    const api = await startSupportPackAdminApi();
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "onboarding-support-pack-errors-"));

    try {
      const createPath = writeJson(tempDir, "create.json", createPayload);
      const invalidJsonPath = path.join(tempDir, "invalid.json");
      const missingFilePath = path.join(tempDir, "missing.json");
      fs.writeFileSync(invalidJsonPath, "{ not valid json }");

      const env = {
        ADMIN_API_BASE_URL: api.baseUrl,
        ADMIN_API_KEY: "proof-admin-key",
      };

      const dryRunResult = await runHelper(
        ["create", "--payload", createPath, "--dry-run"],
        env,
      );
      assertContract(
        dryRunResult.status === 0,
        `S02 contract: helper dry-run must exit 0. Output: ${combinedOutput(dryRunResult) || "<empty>"}`,
      );
      expect(JSON.parse(dryRunResult.stdout)).toMatchObject({
        ok: true,
        action: "create",
        dryRun: true,
      });
      expect(api.state.requests).toEqual([]);
      assertSecretsMasked(
        combinedOutput(dryRunResult),
        createPayload.secrets,
        "S02 contract (dry-run)",
      );

      const missingFileResult = await runHelper(
        ["create", "--payload", missingFilePath],
        env,
      );
      assertContract(
        missingFileResult.status !== 0,
        "S02 contract: helper must fail when the payload file is missing.",
      );
      assertContract(
        /missing_file/i.test(combinedOutput(missingFileResult)),
        `S02 contract: helper missing-file failure must expose a structured missing_file signal. Output: ${combinedOutput(missingFileResult) || "<empty>"}`,
      );
      assertContract(
        combinedOutput(missingFileResult).includes(missingFilePath),
        `S02 contract: helper missing-file failure must name the missing payload path. Output: ${combinedOutput(missingFileResult) || "<empty>"}`,
      );

      const invalidJsonResult = await runHelper(
        ["create", "--payload", invalidJsonPath],
        env,
      );
      assertContract(
        invalidJsonResult.status !== 0,
        "S02 contract: helper must fail when the payload file is not valid JSON.",
      );
      assertContract(
        /invalid_json/i.test(combinedOutput(invalidJsonResult)),
        `S02 contract: helper invalid-json failure must expose a structured invalid_json signal. Output: ${combinedOutput(invalidJsonResult) || "<empty>"}`,
      );
      assertContract(
        combinedOutput(invalidJsonResult).includes(invalidJsonPath),
        `S02 contract: helper invalid-json failure must name the broken payload path. Output: ${combinedOutput(invalidJsonResult) || "<empty>"}`,
      );

      const httpFailureResult = await runHelper(
        ["create", "--payload", createPath],
        {
          ...env,
          ADMIN_API_BASE_URL: `${api.baseUrl}/missing`,
        },
      );
      assertContract(
        httpFailureResult.status !== 0,
        "S02 contract: helper must fail when the admin API returns a non-2xx response.",
      );
      assertContract(
        /http_error/i.test(combinedOutput(httpFailureResult)),
        `S02 contract: helper HTTP failure must expose a structured http_error signal. Output: ${combinedOutput(httpFailureResult) || "<empty>"}`,
      );
      assertContract(
        /404/.test(combinedOutput(httpFailureResult)),
        `S02 contract: helper HTTP failure must expose the observed status code for operators. Output: ${combinedOutput(httpFailureResult) || "<empty>"}`,
      );
    } finally {
      await api.close();
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  test("payload contract: checked-in onboarding starters cover the golden path plus dental, med_spa, and real_estate with tenant-held secret fields", () => {
    requireFile(
      payloadDir,
      "S02 contract: missing docs/internal/payloads/ directory; future tasks must ship checked-in onboarding payload starters.",
    );

    for (const contract of payloadContracts) {
      const payload = readJsonFixture(contract.relativePath);
      const contextLabel = `S02 contract (${contract.relativePath})`;
      const companyIndustry = payload.config?.company?.industry;

      assertContract(
        typeof payload.slug === "string" && payload.slug.length > 0,
        `${contextLabel}: payload must include a non-empty slug so operators can onboard tenants without editing code.`,
      );
      assertContract(
        typeof payload.name === "string" && payload.name.length > 0,
        `${contextLabel}: payload must include a non-empty name.`,
      );
      assertContract(
        payload.config && typeof payload.config === "object",
        `${contextLabel}: payload must include a config object.`,
      );
      assertContract(
        payload.secrets && typeof payload.secrets === "object",
        `${contextLabel}: payload must include a secrets object.`,
      );
      assertContract(
        typeof payload.config.company?.name === "string",
        `${contextLabel}: payload must include config.company.name.`,
      );
      assertContract(
        typeof companyIndustry === "string" && companyIndustry.length > 0,
        `${contextLabel}: payload must include config.company.industry.`,
      );
      assertContract(
        !deprecatedIndustryValues.has(companyIndustry),
        `${contextLabel}: payload must stay off the deprecated coaching/generic wedge and point operators at the active dental / med_spa / real_estate package instead.`,
      );
      assertContract(
        typeof payload.config.company?.timezone === "string",
        `${contextLabel}: payload must include config.company.timezone.`,
      );
      assertContract(
        typeof payload.config.company?.business_hours?.start === "string" &&
          typeof payload.config.company?.business_hours?.end === "string",
        `${contextLabel}: payload must include config.company.business_hours so operators are not starting from the legacy generic example.`,
      );
      assertContract(
        Array.isArray(payload.config.company?.business_hours?.days) &&
          payload.config.company.business_hours.days.length > 0,
        `${contextLabel}: payload must include config.company.business_hours.days.`,
      );
      assertContract(
        payload.config.agent?.language === "es",
        `${contextLabel}: payload must default config.agent.language to es for the current wedge packaging.`,
      );
      assertContract(
        typeof payload.config.qualification?.max_questions === "number" &&
          payload.config.qualification.max_questions > 0,
        `${contextLabel}: payload must include config.qualification.max_questions so operators start from an industry-ready qualification baseline.`,
      );
      assertContract(
        payload.config.messaging?.whatsapp_provider === "meta",
        `${contextLabel}: payload must pin config.messaging.whatsapp_provider to meta for the sanctioned WhatsApp golden path.`,
      );
      assertContract(
        payload.config.crm?.provider === "hubspot",
        `${contextLabel}: payload must pin config.crm.provider to hubspot for the sanctioned CRM golden path.`,
      );
      assertContract(
        typeof payload.config.crm?.pipeline === "string" && payload.config.crm.pipeline.length > 0,
        `${contextLabel}: payload must include config.crm.pipeline so operators start from a concrete HubSpot staging default.`,
      );
      assertContract(
        payload.config.booking?.provider === "calendly",
        `${contextLabel}: payload must pin config.booking.provider to calendly so it matches the sanctioned booking-manager contract.`,
      );
      assertContract(
        typeof payload.config.booking?.calendly_api_key === "string" &&
          /replace-with/i.test(payload.config.booking.calendly_api_key),
        `${contextLabel}: payload must keep the Calendly API credential as a tenant-held placeholder inside config.booking.calendly_api_key.`,
      );
      assertContract(
        typeof payload.config.booking?.calendly_event_type_uri === "string" &&
          payload.config.booking.calendly_event_type_uri.includes("event_types"),
        `${contextLabel}: payload must include config.booking.calendly_event_type_uri so operators can wire the real Calendly event type without inventing new shape.`,
      );
      assertContract(
        typeof payload.config.booking?.fallback_link === "string" &&
          payload.config.booking.fallback_link.length > 0,
        `${contextLabel}: payload must include config.booking.fallback_link for booking fallback messages.`,
      );
      assertContract(
        payload.config.notifications?.hot_lead_alert?.enabled === true,
        `${contextLabel}: payload must enable notifications.hot_lead_alert for the operator golden path.`,
      );
      assertContract(
        payload.config.notifications?.daily_summary?.enabled === true &&
          typeof payload.config.notifications.daily_summary.time === "string",
        `${contextLabel}: payload must include notifications.daily_summary defaults.`,
      );
      assertContract(
        payload.config.lead_sources?.landing_page?.enabled === true,
        `${contextLabel}: payload must enable config.lead_sources.landing_page for the sanctioned form smoke path.`,
      );
      assertContract(
        payload.config.messaging?.twilio === undefined,
        `${contextLabel}: payload must not present Twilio as an equally hardened default in the shipped starters.`,
      );
      assertContract(
        payload.config.crm?.location_id === undefined &&
          payload.config.crm?.api_key === undefined &&
          payload.config.crm?.pipedrive === undefined,
        `${contextLabel}: payload must not drift back to GHL/Pipedrive-style defaults in the shipped golden-path starters.`,
      );
      assertContract(
        typeof payload.secrets.form_webhook_secret === "string" &&
          /replace-with/i.test(payload.secrets.form_webhook_secret),
        `${contextLabel}: payload must include secrets.form_webhook_secret as a tenant-held placeholder.`,
      );
      assertContract(
        typeof payload.secrets.whatsapp_api_key === "string" &&
          /replace-with/i.test(payload.secrets.whatsapp_api_key),
        `${contextLabel}: payload must include secrets.whatsapp_api_key as a tenant-held placeholder.`,
      );
      assertContract(
        typeof payload.secrets.whatsapp_phone_number_id === "string" &&
          /replace-with/i.test(payload.secrets.whatsapp_phone_number_id),
        `${contextLabel}: payload must include secrets.whatsapp_phone_number_id as a tenant-held placeholder.`,
      );
      assertContract(
        typeof payload.secrets.hubspot_api_key === "string" &&
          /replace-with/i.test(payload.secrets.hubspot_api_key),
        `${contextLabel}: payload must include secrets.hubspot_api_key as a tenant-held placeholder.`,
      );
      assertContract(
        typeof payload.secrets.meta_app_secret === "string" &&
          /replace-with/i.test(payload.secrets.meta_app_secret),
        `${contextLabel}: payload must include secrets.meta_app_secret as a tenant-held placeholder for Meta signature validation.`,
      );

      if (contract.expectedIndustry) {
        assertContract(
          companyIndustry === contract.expectedIndustry,
          `${contextLabel}: config.company.industry must be ${contract.expectedIndustry} so the starter payload stays locked to the intended wedge.`,
        );
      } else {
        for (const activeIndustry of ["dental", "med_spa", "real_estate"]) {
          assertContract(
            companyIndustry.includes(activeIndustry),
            `${contextLabel}: the shared golden-path starter must tell operators to replace config.company.industry with one of dental, med_spa, or real_estate.`,
          );
        }
      }
    }
  });

  test("doc contract: README and internal operator docs route support to the sanctioned smoke and diagnostics surfaces and warn against unsafe tenant-detail handoffs", () => {
    for (const contract of docContracts) {
      const absolutePath = path.join(repoRoot, contract.relativePath);
      requireFile(
        absolutePath,
        `S02 contract: missing ${contract.relativePath}; future tasks must publish this operator-pack doc.`,
      );

      const contents = fs.readFileSync(absolutePath, "utf8");
      for (const check of contract.checks) {
        assertContract(
          check.pattern.test(contents),
          `S02 contract: ${contract.relativePath} must mention ${check.label} so operators follow the shipped helper/docs instead of tribal knowledge.`,
        );
      }
    }
  });
});
