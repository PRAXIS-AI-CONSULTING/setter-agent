# S02: Internal onboarding and support pack

**Goal:** Package the existing admin API, tenant-scoped smoke helper, and runtime diagnostics into a safe internal operator flow that can create, update, deactivate, smoke-test, and troubleshoot a tenant without editing core code.
**Demo:** A future agent can run the S02 operational contract suite, use a checked-in helper to preview and execute create/update/deactivate flows with redacted output and full-object update protection, and follow the onboarding docs plus payload starters to onboard a `dental`, `med_spa`, or `real_estate` tenant through the sanctioned smoke and diagnostics surfaces.

## Must-Haves

- A checked-in operational contract test suite freezes the operator workflow for create, update, deactivate, smoke, and troubleshoot, including at least one failure-path assertion and redaction rule.
- A sanctioned helper wraps `POST /admin/tenants`, `PUT /admin/tenants/:id`, and `DELETE /admin/tenants/:id` safely, requiring full-object update semantics for nested `config` / `secrets` changes and redacting secrets in normal output.
- Canonical tenant payload starters exist for the shared golden path plus `dental`, `med_spa`, and `real_estate`, with tenant-held webhook/provider secret placeholders and no reuse of the legacy generic example as the shipped onboarding starter.
- Internal docs tell operators exactly how to create, update, deactivate, smoke-test, and troubleshoot a tenant via `scripts/test-webhook.sh`, `GET /health`, and `GET /admin/runtime/diagnostics`, while explicitly warning against raw `GET /admin/tenants/:id` handoffs, partial nested `PUT`s, and archive-only proof surfaces.

## Proof Level

- This slice proves: contract + operational packaging for the internal operator workflow
- Real runtime required: no
- Human/UAT required: no

## Verification

- `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js`
- `bash scripts/verify-s01-runtime-truth.sh`

## Observability / Diagnostics

- Runtime signals: structured helper JSON for dry-runs, success, and failure; existing redacted readiness/worker state from S01 via `/health` and `/admin/runtime/diagnostics`.
- Inspection surfaces: `scripts/admin/manage-tenant.js`, `bash scripts/test-webhook.sh`, `GET /health`, `GET /admin/runtime/diagnostics`, and the checked-in onboarding/support docs.
- Failure visibility: helper error codes/messages for missing env, validation, fetch, merge, and HTTP failures; smoke assertion failures from `scripts/test-webhook.sh`; runtime dependency and worker failure metadata from diagnostics.
- Redaction constraints: never print `ADMIN_API_KEY`, tenant secrets, provider tokens, or raw `GET /admin/tenants/:id` payloads in helper output, docs examples, or test fixtures.

## Integration Closure

- Upstream surfaces consumed: `src/routes/admin.js`, `src/services/tenant-service.js`, `src/services/tenant-services-factory.js`, `src/integrations/calendar/booking-manager.js`, `scripts/test-webhook.sh`, `README.md`, `config/client-config.example.json`
- New wiring introduced in this slice: an operator-safe CLI wrapper around the existing admin API, canonical wedge payload starters, and internal runbooks that route smoke and troubleshooting to the S01 inspection surfaces.
- What remains before the milestone is truly usable end-to-end: S03 must finalize the active wedge and honest support-tier messaging across the rest of the product surface, and S04 must prove the assembled WhatsApp + HubSpot + Calendly flow on Railway with a real tenant and live credentials.

## Tasks

- [x] **T01: Lock S02 with an operational contract suite** `est:45m`
  - Why: R002 needs an objective proof boundary before helper, payload, and doc work lands, or the internal operator pack will drift quietly.
  - Files: `tests/operational-onboarding-support-pack.test.js`, `tests/helpers/onboarding-support-fixtures.js`
  - Do: Add a failing Jest suite and minimal fixtures that assert the required helper commands, payload starter set, doc safety rules, structured failure-path output, and redaction behavior for the operator workflow.
  - Verify: `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js || true`
  - Done when: the new suite names the exact S02 contract and fails against the current repo state because the helper/assets/docs do not exist yet.
- [x] **T02: Ship a safe tenant admin helper** `est:1h`
  - Why: Internal operators need a repeatable way to create, update, and deactivate tenants through the real admin API without hand-editing nested JSON or leaking secrets.
  - Files: `scripts/admin/manage-tenant.js`, `tests/operational-onboarding-support-pack.test.js`, `tests/helpers/onboarding-support-fixtures.js`
  - Do: Implement a CLI helper for create/update/deactivate with `--help` and `--dry-run`, require admin base URL/key env, fetch the current tenant before updates, deep-merge explicit `config` and `secrets` changes into a full-object `PUT`, and emit structured redacted JSON on success/failure.
  - Verify: `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js`
  - Done when: the helper can preview and execute create/update/deactivate flows safely, and the contract suite proves missing-env, merge, and redaction behavior.
- [x] **T03: Add canonical golden-path onboarding payloads** `est:45m`
  - Why: R002 and supporting R004 need checked-in starters aligned to the honest WhatsApp + HubSpot + Calendly stack and active wedges instead of the legacy generic example.
  - Files: `docs/internal/payloads/tenant-golden-path.json`, `docs/internal/payloads/tenant-dental.json`, `docs/internal/payloads/tenant-med_spa.json`, `docs/internal/payloads/tenant-real_estate.json`, `tests/operational-onboarding-support-pack.test.js`
  - Do: Create one shared golden-path payload starter plus `dental`, `med_spa`, and `real_estate` variants that match the real tenant config shape, keep webhook/provider secrets as placeholders, and avoid implying parity for secondary providers or old coaching/GHL-first framing.
  - Verify: `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js`
  - Done when: operators have copyable payload starters for the sanctioned stack and the tests prove the wedge-specific files exist with the required safety boundaries.
- [x] **T04: Publish the onboarding checklist and support runbooks** `est:45m`
  - Why: The slice is not real until a future operator can follow one checked-in path to onboard, smoke, inspect, update, deactivate, and triage a tenant without tribal knowledge.
  - Files: `docs/internal-onboarding-checklist.md`, `docs/internal-ops-runbook.md`, `docs/internal-troubleshooting-matrix.md`, `README.md`, `tests/operational-onboarding-support-pack.test.js`
  - Do: Document the create/update/deactivate workflow around the helper, show the sanctioned `scripts/test-webhook.sh` smoke path, route troubleshooting to `/health` and `/admin/runtime/diagnostics`, warn against raw tenant-detail handoffs and archive-only proofs, and link the new operator pack from the README without broadening support claims.
  - Verify: `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js && bash scripts/verify-s01-runtime-truth.sh`
  - Done when: the checked-in docs form one coherent operator path, reinforce the S01 runtime truth, and explicitly document the current safety limitations.

## Files Likely Touched

- `tests/operational-onboarding-support-pack.test.js`
- `tests/helpers/onboarding-support-fixtures.js`
- `scripts/admin/manage-tenant.js`
- `docs/internal/payloads/tenant-golden-path.json`
- `docs/internal/payloads/tenant-dental.json`
- `docs/internal/payloads/tenant-med_spa.json`
- `docs/internal/payloads/tenant-real_estate.json`
- `docs/internal-onboarding-checklist.md`
- `docs/internal-ops-runbook.md`
- `docs/internal-troubleshooting-matrix.md`
- `README.md`
