const REQUIRED_PROOF_BUNDLE_FILES = [
  "summary.md",
  "deploy-context.json",
  "preflight-health.json",
  "preflight-runtime-diagnostics.json",
  "smoke-transcript.txt",
  "post-booking-runtime-diagnostics.json",
  "proof-timeline.md",
];

const REQUIRED_JSON_BUNDLE_FILES = [
  "deploy-context.json",
  "preflight-health.json",
  "preflight-runtime-diagnostics.json",
  "post-booking-runtime-diagnostics.json",
];

const REQUIRED_SUMMARY_CHECKS = [
  {
    label: "Railway deploy context",
    pattern: /railway\s+(deploy|deployment|restart)/i,
  },
  {
    label: "tenant slug evidence",
    pattern: /tenant[\s_-]+slug/i,
  },
  {
    label: "form smoke evidence",
    pattern: /form\s+smoke|scripts\/test-webhook\.sh/i,
  },
  {
    label: "WhatsApp provider confirmation",
    pattern: /whatsapp/i,
  },
  {
    label: "HubSpot provider confirmation",
    pattern: /hubspot/i,
  },
  {
    label: "Calendly provider confirmation",
    pattern: /calendly/i,
  },
  {
    label: "booking confirmation state",
    pattern: /booking\s+confirmed|booking\s+confirmation/i,
  },
  {
    label: "restart re-smoke evidence",
    pattern: /restart|re-smoke|re-smoke/i,
  },
  {
    label: "rollback evidence",
    pattern: /rollback/i,
  },
  {
    label: "single-service caveat",
    pattern: /single-service|single service/i,
  },
];

const SANCTIONED_PROOF_SURFACE_CHECKS = [
  {
    label: "tenant helper",
    pattern: /scripts\/admin\/manage-tenant\.js/i,
  },
  {
    label: "tenant-scoped smoke helper",
    pattern: /scripts\/test-webhook\.sh/i,
  },
  {
    label: "health surface",
    pattern: /\/health\b/i,
  },
  {
    label: "runtime diagnostics surface",
    pattern: /\/admin\/runtime\/diagnostics\b/i,
  },
  {
    label: "Railway runbook",
    pattern: /docs\/railway-runbook\.md/i,
  },
  {
    label: "proof artifact bundle path",
    pattern: /artifacts\/railway-proof\/latest\/?/i,
  },
  {
    label: "proof verifier command",
    pattern: /scripts\/verify-s04-railway-proof-pack\.sh/i,
  },
];

const REQUIRED_CHECKLIST_RULES = [
  {
    label: "provider-side WhatsApp confirmation rule",
    pattern: /provider-side[\s\S]*whatsapp|confirm[\s\S]*whatsapp/i,
  },
  {
    label: "provider-side HubSpot confirmation rule",
    pattern: /provider-side[\s\S]*hubspot|confirm[\s\S]*hubspot/i,
  },
  {
    label: "provider-side Calendly confirmation rule",
    pattern: /provider-side[\s\S]*calendly|confirm[\s\S]*calendly/i,
  },
  {
    label: "fresh request id requirement",
    pattern: /fresh request id|fresh request ids|request id/i,
  },
  {
    label: "restart and re-smoke requirement",
    pattern: /restart[\s\S]*re-smoke|re-smoke[\s\S]*restart/i,
  },
  {
    label: "rollback evidence requirement",
    pattern: /rollback/i,
  },
  {
    label: "missing live prerequisite blocker wording",
    pattern: /missing live prerequisite|blocked/i,
  },
  {
    label: "packaged wedge boundary",
    pattern: /dental[\s\S]*med_spa[\s\S]*real_estate/i,
  },
  {
    label: "200 response is not enough warning",
    pattern: /200[\s\S]*(not enough|does not count|alone is not proof)/i,
  },
  {
    label: "deploy-wide fallback warning",
    pattern: /deploy-wide fallback|compatibility path|canonical proof path/i,
  },
];

const REQUIRED_PATCH_PROVIDER_CONTRACT = [
  {
    path: ["config", "messaging", "whatsapp_provider"],
    expected: "meta",
    label: "Meta WhatsApp provider",
  },
  {
    path: ["config", "crm", "provider"],
    expected: "hubspot",
    label: "HubSpot CRM provider",
  },
];

const REQUIRED_PATCH_SECRET_PLACEHOLDERS = [
  {
    path: ["secrets", "whatsapp_webhook_verify_token"],
    label: "WhatsApp verify token",
  },
  {
    path: ["secrets", "calendly_webhook_signing_key"],
    label: "Calendly webhook signing key",
  },
];

const REPO_DOC_CONTRACTS = [
  {
    relativePath: "README.md",
    checks: [
      {
        label: "Railway proof checklist link",
        pattern: /docs\/internal-railway-proof-checklist\.md/i,
      },
      {
        label: "proof artifact bundle path",
        pattern: /artifacts\/railway-proof\/latest\/?/i,
      },
      {
        label: "proof verifier command",
        pattern: /scripts\/verify-s04-railway-proof-pack\.sh/i,
      },
      {
        label: "WhatsApp proof requirement",
        pattern: /whatsapp/i,
      },
      {
        label: "HubSpot proof requirement",
        pattern: /hubspot/i,
      },
      {
        label: "Calendly proof requirement",
        pattern: /calendly/i,
      },
      {
        label: "200 is not enough warning",
        pattern: /200[\s\S]*(not enough|not production proof|truthful proof)/i,
      },
      {
        label: "restart re-smoke guidance",
        pattern: /restart[\s\S]*re-smoke|re-smoke[\s\S]*restart/i,
      },
      {
        label: "blocked-state handoff wording",
        pattern: /blocked|missing live prerequisite/i,
      },
    ],
  },
  {
    relativePath: "docs/railway-runbook.md",
    checks: [
      {
        label: "Railway proof checklist link",
        pattern: /docs\/internal-railway-proof-checklist\.md/i,
      },
      {
        label: "proof artifact bundle path",
        pattern: /artifacts\/railway-proof\/latest\/?/i,
      },
      {
        label: "proof verifier command",
        pattern: /scripts\/verify-s04-railway-proof-pack\.sh/i,
      },
      {
        label: "provider-side WhatsApp requirement",
        pattern: /provider-side[\s\S]*whatsapp|whatsapp/i,
      },
      {
        label: "provider-side HubSpot requirement",
        pattern: /provider-side[\s\S]*hubspot|hubspot/i,
      },
      {
        label: "provider-side Calendly requirement",
        pattern: /provider-side[\s\S]*calendly|calendly/i,
      },
      {
        label: "200 is not enough warning",
        pattern: /200[\s\S]*(not enough|not proof)/i,
      },
      {
        label: "restart re-smoke guidance",
        pattern: /restart[\s\S]*re-smoke|re-smoke[\s\S]*restart/i,
      },
      {
        label: "rollback evidence guidance",
        pattern: /rollback/i,
      },
      {
        label: "blocked-state wording",
        pattern: /blocked|missing live prerequisite/i,
      },
    ],
  },
  {
    relativePath: "docs/internal-onboarding-checklist.md",
    checks: [
      {
        label: "Railway proof checklist escalation",
        pattern: /docs\/internal-railway-proof-checklist\.md/i,
      },
      {
        label: "proof artifact bundle path",
        pattern: /artifacts\/railway-proof\/latest\/?/i,
      },
      {
        label: "proof verifier command",
        pattern: /scripts\/verify-s04-railway-proof-pack\.sh/i,
      },
      {
        label: "packaged wedge boundary",
        pattern: /dental[\s\S]*med_spa[\s\S]*real_estate/i,
      },
      {
        label: "200 is not enough warning",
        pattern: /200[\s\S]*(not enough|not production proof|alone)/i,
      },
      {
        label: "restart re-smoke and rollback guidance",
        pattern: /restart[\s\S]*re-smoke[\s\S]*rollback|rollback[\s\S]*restart[\s\S]*re-smoke/i,
      },
      {
        label: "blocked-state wording",
        pattern: /blocked|missing live prerequisite/i,
      },
    ],
  },
  {
    relativePath: "docs/internal-ops-runbook.md",
    checks: [
      {
        label: "Railway proof checklist escalation",
        pattern: /docs\/internal-railway-proof-checklist\.md/i,
      },
      {
        label: "proof artifact bundle path",
        pattern: /artifacts\/railway-proof\/latest\/?/i,
      },
      {
        label: "proof verifier command",
        pattern: /scripts\/verify-s04-railway-proof-pack\.sh/i,
      },
      {
        label: "packaged wedge boundary",
        pattern: /dental[\s\S]*med_spa[\s\S]*real_estate/i,
      },
      {
        label: "200 is not enough warning",
        pattern: /200[\s\S]*(not enough|not proof|blocked)/i,
      },
      {
        label: "restart re-smoke guidance",
        pattern: /restart[\s\S]*re-smoke|re-smoke[\s\S]*restart/i,
      },
      {
        label: "rollback evidence guidance",
        pattern: /rollback/i,
      },
      {
        label: "blocked-state wording",
        pattern: /blocked|missing live prerequisite/i,
      },
    ],
  },
  {
    relativePath: "docs/internal-troubleshooting-matrix.md",
    checks: [
      {
        label: "Railway proof checklist escalation",
        pattern: /docs\/internal-railway-proof-checklist\.md/i,
      },
      {
        label: "proof artifact bundle path",
        pattern: /artifacts\/railway-proof\/latest\/?/i,
      },
      {
        label: "proof verifier command",
        pattern: /scripts\/verify-s04-railway-proof-pack\.sh/i,
      },
      {
        label: "200 is not enough warning",
        pattern: /200[\s\S]*(not enough|not proof|alone)/i,
      },
      {
        label: "restart re-smoke and rollback evidence guidance",
        pattern: /restart[\s\S]*re-smoke[\s\S]*rollback|rollback[\s\S]*restart[\s\S]*re-smoke/i,
      },
      {
        label: "blocked-state wording",
        pattern: /blocked|missing live prerequisite/i,
      },
    ],
  },
];

const REQUIRED_TIMELINE_CHECKS = [
  {
    label: "deploy or restart checkpoint",
    pattern: /deploy|restart/i,
  },
  {
    label: "smoke checkpoint",
    pattern: /smoke|scripts\/test-webhook\.sh/i,
  },
  {
    label: "WhatsApp checkpoint",
    pattern: /whatsapp/i,
  },
  {
    label: "HubSpot checkpoint",
    pattern: /hubspot/i,
  },
  {
    label: "Calendly checkpoint",
    pattern: /calendly/i,
  },
  {
    label: "rollback checkpoint",
    pattern: /rollback/i,
  },
];

const BLOCKED_STATE_PATTERNS = [
  /blocked/i,
  /missing live prerequisite/i,
  /not executed/i,
];

const DISALLOWED_ARTIFACT_PATTERNS = [
  {
    label: "raw admin key",
    pattern: /x-admin-key\s*[:=]\s*(?!\[REDACTED\]|redacted|masked|\*\*\*)\S+/i,
  },
  {
    label: "raw bearer token",
    pattern: /authorization\s*[:=]\s*bearer\s+(?!\[REDACTED\]|redacted|masked|\*\*\*)[a-z0-9._-]{8,}/i,
  },
  {
    label: "raw tenant secret value",
    pattern:
      /"(?:form_webhook_secret|whatsapp_api_key|hubspot_api_key|meta_app_secret|calendly_webhook_signing_key|whatsapp_webhook_verify_token|openai_api_key)"\s*:\s*"(?!\[REDACTED\]|redacted|masked|replace-with|<redacted>|\*\*\*)[^"\n]+"/i,
  },
  {
    label: "unmasked phone number",
    pattern: /\+[1-9]\d{9,14}/,
  },
];

module.exports = {
  BLOCKED_STATE_PATTERNS,
  DISALLOWED_ARTIFACT_PATTERNS,
  REPO_DOC_CONTRACTS,
  REQUIRED_CHECKLIST_RULES,
  REQUIRED_JSON_BUNDLE_FILES,
  REQUIRED_PATCH_PROVIDER_CONTRACT,
  REQUIRED_PATCH_SECRET_PLACEHOLDERS,
  REQUIRED_PROOF_BUNDLE_FILES,
  REQUIRED_SUMMARY_CHECKS,
  REQUIRED_TIMELINE_CHECKS,
  SANCTIONED_PROOF_SURFACE_CHECKS,
};
