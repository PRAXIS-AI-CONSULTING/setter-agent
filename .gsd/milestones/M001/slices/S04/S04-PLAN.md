# S04: Railway production proof

**Goal:** Turn the already-validated S01/S02/S03 contracts into one truthful Railway proof pack that can either prove the real `POST /webhook/:tenantSlug/form` → WhatsApp + HubSpot + Calendly flow on a priority tenant or leave a tenant-safe blocked bundle naming the exact missing live prerequisite.
**Demo:** A future agent can run the S04 proof-pack contract checks, follow one checked-in Railway proof checklist, inspect `artifacts/railway-proof/latest/`, and see either real Railway deploy/smoke/provider/restart evidence for a `dental`, `med_spa`, or `real_estate` tenant or an explicit blocker bundle instead of a fake green claim.

## Must-Haves

- A checked-in S04 proof-pack regression suite freezes the required Railway proof contract: checklist doc, live-proof tenant patch, stable artifact bundle path/files, sanctioned helper/smoke/runtime references, restart + rollback evidence steps, and blocked-state wording.
- Internal proof instructions extend the S02 operator flow instead of inventing a parallel path: tenant creation/update must still run through `scripts/admin/manage-tenant.js`, ingress proof through `bash scripts/test-webhook.sh`, and runtime inspection through `/health` plus `/admin/runtime/diagnostics`.
- A stable tenant-safe artifact bundle exists at `artifacts/railway-proof/latest/` with required files for deploy context, preflight health, preflight diagnostics, smoke transcript, post-booking diagnostics, proof timeline, and summary, and it must support both successful proof and explicit blocked-state capture.
- The live proof contract explicitly requires provider-side confirmation for WhatsApp, HubSpot, and Calendly plus a Railway restart/re-smoke check; a 200 webhook response alone is not allowed to count as production proof.
- Repo docs and verifier commands point operators to the same proof pack, rollback path, and redaction boundaries so a future agent can localize whether the system is proven, blocked on env, or broken after restart.

## Proof Level

- This slice proves: final-assembly on a real Railway deployment when live tenant credentials are available; otherwise it proves a truthful blocked operational handoff rather than a false-green claim.
- Real runtime required: yes
- Human/UAT required: yes

## Verification

- `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js`
- `bash scripts/verify-s04-railway-proof-pack.sh`
- `bash scripts/verify-s01-runtime-truth.sh`
- Inspect `artifacts/railway-proof/latest/summary.md` plus sibling JSON/text artifacts to confirm they show either: (a) real Railway deploy + form smoke + WhatsApp + HubSpot + Calendly + restart/rollback evidence for one priority tenant, or (b) an explicit blocked state naming the missing live prerequisite without leaking secrets.

## Observability / Diagnostics

- Runtime signals: redacted helper JSON from `scripts/admin/manage-tenant.js`, `/health` readiness, `/admin/runtime/diagnostics` dependency/worker timestamps and `last_error`, proof timeline timestamps, smoke request IDs, and explicit restart/rollback status captured in the bundle.
- Inspection surfaces: `docs/internal-railway-proof-checklist.md`, `docs/internal/payloads/tenant-railway-proof-patch.json`, `artifacts/railway-proof/latest/*`, `bash scripts/test-webhook.sh`, `bash scripts/verify-s04-railway-proof-pack.sh`, `GET /health`, and `GET /admin/runtime/diagnostics`.
- Failure visibility: blocked summary state, missing-live-prerequisite notes, preflight/runtime diagnostic snapshots, smoke transcript failures, restart freshness checks, and rollback result recorded in `summary.md` and `proof-timeline.md`.
- Redaction constraints: never store raw tenant JSON, provider tokens, admin keys, full phone numbers, or unredacted provider webhook payloads; artifacts must stay shareable and tenant-safe.

## Integration Closure

- Upstream surfaces consumed: `scripts/admin/manage-tenant.js`, `docs/internal/payloads/tenant-*.json`, `bash scripts/test-webhook.sh`, `docs/railway-runbook.md`, `docs/internal-onboarding-checklist.md`, `docs/internal-ops-runbook.md`, `docs/internal-troubleshooting-matrix.md`, `README.md`, `src/index.js`, `src/routes/admin.js`, `src/services/runtime-status.js`
- New wiring introduced in this slice: a canonical Railway proof checklist, a live-proof tenant patch layered on top of the S02 starters, a stable proof artifact bundle plus verifier, repo docs wired to the same sanctioned proof path, and a live execution checkpoint that either records real Railway evidence or an explicit blocker.
- What remains before the milestone is truly usable end-to-end: nothing inside M001 if the live Railway proof succeeds; otherwise only the explicitly recorded live Railway/provider credential blocker remains.

## Tasks

- [x] **T01: Lock S04 with a Railway proof-pack contract suite** `est:45m`
  - Why: R001 still has no executable boundary for the proof pack, so the first step is to freeze the exact docs, artifacts, and evidence rules this slice must satisfy.
  - Files: `tests/railway-production-proof-pack.test.js`, `tests/helpers/railway-production-proof-pack-fixtures.js`
  - Do: Add a failing Jest suite and minimal fixtures that assert the required checklist file, live-proof patch, stable artifact bundle files, sanctioned helper/runtime references, provider-confirmation language, restart/rollback steps, blocked-state wording, and tenant-safe redaction expectations.
  - Verify: `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js || true`
  - Done when: the new suite names the exact S04 proof contract and fails against the current repo because the proof pack assets and wiring do not exist yet.
- [ ] **T02: Publish the Railway proof checklist and live-proof tenant patch** `est:45m`
  - Why: Operators need one sanctioned path from S02 onboarding into S04 live proof, including the extra tenant-held inputs required for real WhatsApp + HubSpot + Calendly verification.
  - Files: `docs/internal-railway-proof-checklist.md`, `docs/internal/payloads/tenant-railway-proof-patch.json`, `tests/railway-production-proof-pack.test.js`
  - Do: Write the internal Railway proof checklist around the real `manage-tenant.js` + `test-webhook.sh` + `/health` + `/admin/runtime/diagnostics` flow, add a tenant-safe live-proof patch file for the extra proof-only secrets/config, and document the restart/rollback/provider-confirmation rules without broadening support beyond the packaged wedge.
  - Verify: `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js || true`
  - Done when: the checklist and patch exist, route operators through the sanctioned proof path, and the remaining contract failures are limited to bundle/doc wiring that later tasks still need to close.
- [ ] **T03: Create the stable Railway proof bundle and verifier** `est:1h`
  - Why: Future agents need one canonical place to inspect current proof state, and the repo needs an executable check that the bundle stays complete, redacted, and blocker-safe.
  - Files: `artifacts/railway-proof/latest/summary.md`, `artifacts/railway-proof/latest/deploy-context.json`, `artifacts/railway-proof/latest/preflight-health.json`, `artifacts/railway-proof/latest/preflight-runtime-diagnostics.json`, `artifacts/railway-proof/latest/smoke-transcript.txt`, `artifacts/railway-proof/latest/post-booking-runtime-diagnostics.json`, `artifacts/railway-proof/latest/proof-timeline.md`, `scripts/verify-s04-railway-proof-pack.sh`
  - Do: Create the stable artifact bundle with tenant-safe blocked placeholders for each required file, encode the mandatory summary keywords and blocker semantics, and add a verifier script that fails on missing files, missing sanctioned references, or obvious secret/PII leakage.
  - Verify: `bash scripts/verify-s04-railway-proof-pack.sh || true`
  - Done when: the stable bundle exists, the verifier can inspect it, and the remaining failures point only at repo doc/test wiring or live execution gaps rather than missing artifact structure.
- [ ] **T04: Wire the proof contract through Railway and operator docs** `est:45m`
  - Why: The proof pack is only real if README, Railway, onboarding, ops, and troubleshooting docs all point to the same checklist, verifier, rollback path, and artifact bundle.
  - Files: `README.md`, `docs/railway-runbook.md`, `docs/internal-onboarding-checklist.md`, `docs/internal-ops-runbook.md`, `docs/internal-troubleshooting-matrix.md`, `tests/railway-production-proof-pack.test.js`, `scripts/verify-s04-railway-proof-pack.sh`
  - Do: Update repo docs so live proof always routes through the new checklist, patch, artifact path, verifier, restart/re-smoke step, rollback evidence step, and explicit blocked-state handling, then tighten the contract test/verifier until the static proof-pack surface is green.
  - Verify: `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js && bash scripts/verify-s04-railway-proof-pack.sh && bash scripts/verify-s01-runtime-truth.sh`
  - Done when: all checked-in proof-pack docs and bundle assets agree on one Railway-first live-proof path and the repo-level verification is green without requiring live provider credentials.
- [ ] **T05: Execute the Railway proof run or record the truthful blocker bundle** `est:1h30m`
  - Why: R001 is only retired when the assembled system is exercised on Railway through the sanctioned tenant flow, or when the repo captures an explicit blocked state instead of pretending the proof passed.
  - Files: `artifacts/railway-proof/latest/summary.md`, `artifacts/railway-proof/latest/deploy-context.json`, `artifacts/railway-proof/latest/preflight-health.json`, `artifacts/railway-proof/latest/preflight-runtime-diagnostics.json`, `artifacts/railway-proof/latest/smoke-transcript.txt`, `artifacts/railway-proof/latest/post-booking-runtime-diagnostics.json`, `artifacts/railway-proof/latest/proof-timeline.md`
  - Do: Use the helper and checklist to create/update the priority tenant, deploy or restart the Railway service, capture preflight health/diagnostics, run the sanctioned form smoke with a fresh request ID, confirm WhatsApp + HubSpot + Calendly on the provider side, perform the Railway restart/re-smoke check, record rollback status, and overwrite the bundle with either real proof evidence or an explicit blocker statement.
  - Verify: `bash scripts/verify-s04-railway-proof-pack.sh && npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js && bash scripts/verify-s01-runtime-truth.sh`
  - Done when: `artifacts/railway-proof/latest/summary.md` truthfully states either a successful Railway golden-path proof for one packaged tenant or the exact live blocker that still prevents R001 validation, with all sibling artifacts updated and redacted.

## Files Likely Touched

- `tests/railway-production-proof-pack.test.js`
- `tests/helpers/railway-production-proof-pack-fixtures.js`
- `docs/internal-railway-proof-checklist.md`
- `docs/internal/payloads/tenant-railway-proof-patch.json`
- `artifacts/railway-proof/latest/summary.md`
- `artifacts/railway-proof/latest/deploy-context.json`
- `artifacts/railway-proof/latest/preflight-health.json`
- `artifacts/railway-proof/latest/preflight-runtime-diagnostics.json`
- `artifacts/railway-proof/latest/smoke-transcript.txt`
- `artifacts/railway-proof/latest/post-booking-runtime-diagnostics.json`
- `artifacts/railway-proof/latest/proof-timeline.md`
- `scripts/verify-s04-railway-proof-pack.sh`
- `README.md`
- `docs/railway-runbook.md`
- `docs/internal-onboarding-checklist.md`
- `docs/internal-ops-runbook.md`
- `docs/internal-troubleshooting-matrix.md`
