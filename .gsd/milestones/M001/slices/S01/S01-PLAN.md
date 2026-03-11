# S01: Runtime truth and deploy surfaces

**Goal:** Make the Railway/env/docs/health/smoke contract match the real tenant-scoped runtime and expose operator-safe diagnostics that can be re-checked locally and in CI.
**Demo:** A future agent can run the S01 verifier, see passing contract tests for truthful health/diagnostics plus tenant-scoped ingress, and follow Railway-first docs/smoke instructions without depending on undocumented legacy routes or broken deploy artifacts.

## Must-Haves

- `/health` and an admin-safe runtime diagnostics surface report truthful, redacted dependency and worker status for the single-service Railway runtime.
- Contract tests exercise the sanctioned tenant-scoped ingress boundary and catch drift in health/readiness and legacy-route behavior.
- Railway-first docs, env templates, smoke tooling, and package/deploy surfaces match the real runtime and stop implying false production paths.
- Secondary surfaces are positioned honestly: legacy unscoped webhook aliases stay migration-only, and tenant/provider secrets are not presented as shared platform env.

## Proof Level

- This slice proves: contract + operational truth for the local/CI Railway-facing runtime surface
- Real runtime required: yes
- Human/UAT required: no

## Verification

- `npm test -- --runInBand --runTestsByPath tests/runtime-health-diagnostics.test.js tests/runtime-ingress-contract.test.js`
- `bash scripts/verify-s01-runtime-truth.sh`

## Observability / Diagnostics

- Runtime signals: structured JSON dependency checks for Redis and Supabase, explicit legacy-route mode, and worker bootstrap/reconcile state with timestamps and last-error metadata.
- Inspection surfaces: `GET /health`, an admin-key-protected runtime diagnostics route under `/admin`, `bash scripts/verify-s01-runtime-truth.sh`, and the sanctioned `scripts/test-webhook.sh` helper.
- Failure visibility: dependency status/reason, worker loop phase and last failure snapshot, smoke assertion failures, and doc/env contract drift surfaced by the verifier.
- Redaction constraints: never expose tenant secrets, provider credentials, admin keys, or raw lead payloads in diagnostics or smoke output.

## Integration Closure

- Upstream surfaces consumed: `src/index.js`, `src/routes/admin.js`, `src/lib/supabase.js`, `src/services/tenant-service.js`, `src/services/tenant-services-factory.js`, `README.md`, `config/.env.example`, `railway.json`, `docker-compose.prod.yml`, `package.json`, `scripts/test-webhook.sh`
- New wiring introduced in this slice: a runtime-status inspection seam wired into health/admin routes, contract tests for tenant-scoped ingress plus diagnostics, and an executable verifier for Railway/env/docs/smoke truth.
- What remains before the milestone is truly usable end-to-end: S02 must package tenant onboarding/update/deactivate and support runbooks, S03 must make the active industry/support-tier language explicit, and S04 must prove the assembled golden path on a real Railway environment with live credentials.

## Tasks

- [x] **T01: Lock the slice with red contract tests and a verifier** `est:45m`
  - Why: S01 needs an objective stopping condition before code or docs change, especially for owned requirements R003 and R005.
  - Files: `package.json`, `package-lock.json`, `tests/runtime-health-diagnostics.test.js`, `tests/runtime-ingress-contract.test.js`, `scripts/verify-s01-runtime-truth.sh`
  - Do: Add any missing test helper dependency needed to exercise the Express runtime, write failing Jest contract tests for truthful health/diagnostics and tenant-scoped ingress/legacy behavior, and add a bash verifier that fails on Railway/env/docs/package drift.
  - Verify: `npm test -- --runInBand --runTestsByPath tests/runtime-health-diagnostics.test.js tests/runtime-ingress-contract.test.js || true && bash scripts/verify-s01-runtime-truth.sh || true`
  - Done when: the new tests and verifier exist, describe the intended S01 contract precisely, and fail against the current drift instead of passing accidentally.
- [x] **T02: Make health and runtime diagnostics truthful** `est:1h`
  - Why: R005 is impossible until the runtime exposes real dependency and worker state instead of false-green checks and log archaeology.
  - Files: `src/index.js`, `src/routes/admin.js`, `src/services/runtime-status.js`, `tests/runtime-health-diagnostics.test.js`
  - Do: Introduce a small runtime-status seam, fix Supabase health to honor query errors, capture single-process worker bootstrap/reconcile state and legacy-route mode, expose an admin-key-protected redacted diagnostics response, and make the new diagnostics tests pass.
  - Verify: `npm test -- --runInBand --runTestsByPath tests/runtime-health-diagnostics.test.js`
  - Done when: `/health` and the admin diagnostics route expose structured dependency/worker truth, include actionable failure reasons, and leak no secrets.
- [x] **T03: Replace the smoke path with sanctioned tenant-scoped ingress** `est:45m`
  - Why: S01 must prove the real ingress boundary instead of the misleading unscoped webhook helper that only works through migration compatibility.
  - Files: `src/index.js`, `scripts/test-webhook.sh`, `package.json`, `tests/runtime-ingress-contract.test.js`
  - Do: Update the smoke helper to require a tenant slug and target `POST /webhook/:tenantSlug/form`, add response assertions and a CI-safe help/dry-run path, make legacy unscoped aliases explicitly secondary/migration-only, and wire package scripts to the honest helper.
  - Verify: `npm test -- --runInBand --runTestsByPath tests/runtime-ingress-contract.test.js && bash scripts/test-webhook.sh --help`
  - Done when: the sanctioned smoke path is the tenant-scoped form ingress, the helper self-documents the contract, and ingress tests no longer rely on legacy aliases.
- [x] **T04: Rewrite the Railway/env/deploy contract to match reality** `est:1h`
  - Why: R003 is only true when operators can follow checked-in docs/config without hitting missing env, broken scripts, or fake production paths.
  - Files: `README.md`, `config/.env.example`, `railway.json`, `docker-compose.prod.yml`, `package.json`, `docs/railway-runbook.md`, `scripts/verify-s01-runtime-truth.sh`
  - Do: Rewrite the deploy story around Railway-first single-service runtime truth, separate platform env from tenant-held provider secrets, correct admin and smoke examples, add rollback/support guidance, and either fix or demote false Docker/package surfaces so the verifier passes.
  - Verify: `bash scripts/verify-s01-runtime-truth.sh`
  - Done when: the checked-in deploy/runbook/env/smoke contract matches the real runtime, calls out secondary surfaces honestly, and can be re-checked without tribal knowledge.

## Files Likely Touched

- `package.json`
- `package-lock.json`
- `tests/runtime-health-diagnostics.test.js`
- `tests/runtime-ingress-contract.test.js`
- `scripts/verify-s01-runtime-truth.sh`
- `src/index.js`
- `src/routes/admin.js`
- `src/services/runtime-status.js`
- `scripts/test-webhook.sh`
- `README.md`
- `config/.env.example`
- `railway.json`
- `docker-compose.prod.yml`
- `docs/railway-runbook.md`
