---
id: S01
parent: M001
milestone: M001
provides:
  - A truthful Railway-first runtime/deploy contract with executable health, diagnostics, ingress, and repo-drift verification
requires: []
affects:
  - M001/S02
  - M001/S03
  - M001/S04
key_files:
  - src/index.js
  - src/routes/admin.js
  - src/services/runtime-status.js
  - src/services/tenant-service.js
  - tests/runtime-health-diagnostics.test.js
  - tests/runtime-ingress-contract.test.js
  - scripts/test-webhook.sh
  - scripts/verify-s01-runtime-truth.sh
  - README.md
  - docs/railway-runbook.md
  - config/.env.example
  - .gsd/REQUIREMENTS.md
key_decisions:
  - Use a shared runtime-status seam so `/health` and `/admin/runtime/diagnostics` report the same redacted runtime truth.
  - Use machine-checkable ingress headers plus a tenant-required smoke helper so sanctioned tenant-scoped ingress is provable without relying on legacy aliases.
  - Treat Railway env as shared runtime config only and keep provider credentials plus tenant webhook secrets out of deploy-wide env.
  - Treat tenant-registry bootstrap failures as real worker failures that degrade runtime state instead of collapsing them into a false-green zero-tenant summary.
patterns_established:
  - Lock slice truth first with contract tests plus a repo verifier, then make runtime/docs/env surfaces match the proof.
  - Pair public redacted health with deeper admin-safe diagnostics sourced from the same runtime snapshot.
  - Keep deploy docs executable by asserting the same README/runbook/env/package boundaries in CI.
observability_surfaces:
  - GET /health
  - GET /admin/runtime/diagnostics
  - POST /webhook/:tenantSlug/form
  - x-tenant-slug response header
  - x-legacy-route-mode response header on migration-only aliases
  - bash scripts/test-webhook.sh --tenant <slug> --secret <tenant-form-webhook-secret>
  - bash scripts/verify-s01-runtime-truth.sh
  - tests/runtime-health-diagnostics.test.js
  - tests/runtime-ingress-contract.test.js
drill_down_paths:
  - .gsd/milestones/M001/slices/S01/tasks/T01-SUMMARY.md
  - .gsd/milestones/M001/slices/S01/tasks/T02-SUMMARY.md
  - .gsd/milestones/M001/slices/S01/tasks/T03-SUMMARY.md
  - .gsd/milestones/M001/slices/S01/tasks/T04-SUMMARY.md
duration: 3h38m
verification_result: passed
completed_at: 2026-03-11T20:23:56-03:00
---

# S01: Runtime truth and deploy surfaces

**Locked the real single-service runtime contract: Railway/env/docs now match reality, health and diagnostics tell the truth, tenant-scoped ingress is the sanctioned smoke path, and slice verification passes end-to-end.**

## What Happened

S01 started by defining the truth boundary before changing runtime behavior. T01 added `supertest`-based contract tests for `/health`, `/admin/runtime/diagnostics`, and the tenant-scoped ingress boundary, plus `scripts/verify-s01-runtime-truth.sh` to fail fast on README/env/package/deploy drift.

T02 implemented `src/services/runtime-status.js` as the shared inspection seam for the single-process Railway runtime. `/health` now reports structured Redis and Supabase truth instead of false-green booleans, while `/admin/runtime/diagnostics` exposes deeper operator-safe state behind `X-Admin-Key`, including dependency reasons, worker snapshots, legacy-route mode, and `last_error`.

T03 replaced the misleading unscoped smoke helper with a tenant-required `scripts/test-webhook.sh` that only exercises `POST /webhook/:tenantSlug/form`, supports `--help` and `--dry-run`, and asserts runtime identity via `x-tenant-slug` plus the absence/presence of migration-only headers.

T04 rewrote the repo's deploy story around Railway single-service truth. `README.md`, `docs/railway-runbook.md`, `config/.env.example`, `package.json`, and `docker-compose.prod.yml` now present Railway as the first-class deploy target, document `/health` and `/admin/runtime/diagnostics` as the first inspection path, and keep provider credentials plus tenant webhook secrets out of deploy-wide env.

During slice closeout, a live degraded-runtime check exposed one remaining observability lie: tenant-registry bootstrap failures were being swallowed as an empty tenant list, which made workers look healthy. That was fixed by treating active-tenant fetch failures as real worker failures, degrading runtime status, and extending `tests/runtime-health-diagnostics.test.js` so future regressions cannot restore the false-green behavior.

## Verification

Passed the slice-plan verification commands:

- `npm test -- --runInBand --runTestsByPath tests/runtime-health-diagnostics.test.js tests/runtime-ingress-contract.test.js`
- `bash scripts/verify-s01-runtime-truth.sh`

Confirmed the observability surfaces against a real local process started with intentionally broken Redis/Supabase endpoints:

- `curl http://127.0.0.1:37777/health | jq '{status, dependencies, workers, ingress}'`
- `curl -H 'X-Admin-Key: local-runtime-check' http://127.0.0.1:37777/admin/runtime/diagnostics | jq '{status, dependencies, workers, ingress, last_error}'`
- `bash scripts/test-webhook.sh --dry-run --url http://127.0.0.1:37777 --tenant acme-dental`

Those live checks proved that degraded dependency state is externally visible, worker bootstrap failure now shows up as `workers.bootstrap.status: "down"` instead of success, legacy-route mode is inspectable, and the sanctioned smoke helper documents the real ingress contract without sending traffic.

## Requirements Advanced

- R001 — Advanced the real tenant-scoped ingress proof surface and smoke helper that S04 will use for full golden-path assembly.
- R002 — Advanced the operator support baseline by shipping truthful health, diagnostics, and smoke surfaces that S02 can build its onboarding/runbook flow around.
- R006 — Advanced honest support-tier behavior by demoting legacy unscoped webhook aliases to migration-only use and by removing tenant/provider credentials from the shared Railway env contract.

## Requirements Validated

- R003 — Validated by the passing runtime contract tests plus `bash scripts/verify-s01-runtime-truth.sh`, which now lock the Railway-first env, docs, commands, health checks, and rollback/support guidance to the real single-service runtime.
- R005 — Validated by passing health/diagnostics contract tests and live degraded-runtime checks showing that dependency failures, worker bootstrap failures, legacy-route mode, and last-error metadata are externally visible without secret leakage or log spelunking.

## New Requirements Surfaced

- none

## Requirements Invalidated or Re-scoped

- none

## Deviations

- A slice-close live runtime check exposed a false-green worker bootstrap condition that was not explicitly called out in the original task summaries. The slice stayed within scope and fixed it before close so runtime failure visibility matched the stated S01 contract.

## Known Limitations

- S01 does not prove tenant create/update/deactivate flows end-to-end; S02 still owns that operator contract.
- S01 does not prove the commercial wedge or full support-tier language across docs/prompts/config; S03 still owns that packaging truth.
- S01 does not prove the assembled golden path on a real Railway environment with live tenant credentials; S04 still owns that production proof.
- Intentionally broken local dependency runs still generate noisy Redis stderr from `ioredis`; the authoritative truth for operators is the HTTP diagnostics surface, not the raw connection spam.

## Follow-ups

- Build S02 around the new authoritative operator surfaces: `/health`, `/admin/runtime/diagnostics`, `scripts/test-webhook.sh`, and the Railway runbook.
- Use S03 to finish honest support-tier positioning for secondary providers and non-priority wedges now that legacy-route and secret-boundary truth is locked.
- Use S04 to run the same health, diagnostics, and smoke checks against a real Railway deployment with a real tenant.

## Files Created/Modified

- `src/services/runtime-status.js` — shared singleton state for dependency truth, worker snapshots, legacy-route mode, and last-error metadata.
- `src/index.js` — truthful `/health`, worker/bootstrap runtime tracking, ingress response headers, and worker-failure degradation logic.
- `src/routes/admin.js` — admin-key-protected runtime diagnostics endpoints.
- `src/services/tenant-service.js` — strict active-tenant fetch path so worker bootstrap failures are not hidden as empty success.
- `tests/runtime-health-diagnostics.test.js` — executable proof for dependency truth, redaction, persisted diagnostics, and worker bootstrap failure visibility.
- `tests/runtime-ingress-contract.test.js` — executable ingress contract for tenant-scoped form intake and migration-only legacy aliases.
- `scripts/test-webhook.sh` — sanctioned tenant-required ingress smoke helper with help and dry-run modes.
- `scripts/verify-s01-runtime-truth.sh` — CI-safe verifier for Railway/env/docs/package/deploy drift.
- `README.md` — Railway-first runtime, smoke, and diagnostics overview.
- `docs/railway-runbook.md` — operator deploy, rollback, and support runbook.
- `config/.env.example` — shared runtime env template with tenant-held secret boundaries.
- `package.json` — honest smoke/deploy scripts plus `supertest` dependency.
- `docker-compose.prod.yml` — explicit local parity/reference demotion.
- `.gsd/REQUIREMENTS.md` — moved R003 and R005 to validated based on slice proof.
- `.gsd/DECISIONS.md` — recorded S01 deploy/observability decisions, including worker bootstrap failure semantics.

## Forward Intelligence

### What the next slice should know
- The authoritative S01 proof stack is now executable and should be reused, not re-invented: targeted Jest contract tests for runtime behavior, `scripts/verify-s01-runtime-truth.sh` for repo truth, and `/health` plus `/admin/runtime/diagnostics` for live inspection.
- The admin diagnostics surface is the fastest way to localize runtime problems because it preserves dependency reasons, worker state, legacy-route mode, and `last_error` from the same shared snapshot.
- The sanctioned ingress contract is now explicit: `POST /webhook/:tenantSlug/form` plus response-header assertions. Anything unscoped is migration-only.

### What's fragile
- Same-process worker health still depends on tenant-registry availability — if Supabase is broken, bootstrap and reconcile status will degrade correctly now, but S04 still has to prove this behaves acceptably on Railway restarts and lifecycle events.
- Raw Redis connection failures are still noisy at the process log layer during intentionally degraded runs, so operators should trust the HTTP diagnostics surface first.

### Authoritative diagnostics
- `GET /admin/runtime/diagnostics` — deepest operator-safe runtime truth for dependency reasons, worker snapshots, legacy-route mode, and the latest runtime failure.
- `GET /health` — fastest public redacted truth for Railway health/readiness plus summarized worker state.
- `bash scripts/verify-s01-runtime-truth.sh` — authoritative repo-contract drift check for docs/env/package/deploy surfaces.

### What assumptions changed
- "Worker bootstrap success can be inferred from the app staying up" — false; a tenant-registry fetch failure can leave the process alive while workers are functionally broken, so runtime status now degrades on bootstrap failure.
- "Legacy smoke helpers are good enough for ingress verification" — false; only the tenant-scoped form route is now treated as sanctioned proof.
