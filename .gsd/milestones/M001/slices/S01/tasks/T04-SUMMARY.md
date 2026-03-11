---
id: T04
parent: S01
milestone: M001
provides:
  - Railway-first deploy and support docs that match the real single-service runtime, plus a tightened verifier for env/package/doc drift
key_files:
  - README.md
  - docs/railway-runbook.md
  - config/.env.example
  - docker-compose.prod.yml
  - package.json
  - scripts/verify-s01-runtime-truth.sh
  - .gsd/DECISIONS.md
key_decisions:
  - Treat Railway env as shared runtime config only; keep provider credentials and tenant webhook secrets in tenant config/secrets instead of deploy-wide env
  - Demote docker-compose.prod.yml to a local parity/reference surface instead of a production source of truth
patterns_established:
  - Keep the checked-in deploy contract executable by pairing operator docs with a repo verifier that asserts the same README/runbook/env/package boundaries in CI
observability_surfaces:
  - GET /health
  - GET /admin/runtime/diagnostics
  - bash scripts/test-webhook.sh --tenant <slug> --secret <tenant-form-webhook-secret>
  - bash scripts/verify-s01-runtime-truth.sh
duration: 53m
verification_result: passed
completed_at: 2026-03-11T20:20:37-03:00
blocker_discovered: false
---

# T04: Rewrite the Railway/env/deploy contract to match reality

**Rewrote the repo's deploy story around Railway single-service truth, split shared env from tenant-held provider secrets, and made the doc/env/package drift verifier pass.**

## What Happened

I replaced the stale README deployment guidance with Railway-first runtime truth: one Node service, Redis + Supabase as required dependencies, `/health` and `/admin/runtime/diagnostics` as the first inspection path, and `scripts/test-webhook.sh` as the sanctioned smoke flow for `POST /webhook/:tenantSlug/form`.

I added `docs/railway-runbook.md` as the operator runbook for deploy, post-deploy checks, rollback, and support. The runbook explicitly calls out that there is no separate worker service, that legacy unscoped webhook aliases are migration-only behind `LEGACY_TENANT_SLUG`, and that rollback/support should always re-check health, admin diagnostics, and the tenant-scoped smoke helper.

I rewrote `config/.env.example` so it now documents only shared runtime settings that actually belong at the Railway service layer. Provider credentials, tenant form secrets, CRM/calendar credentials, and SMTP settings are intentionally omitted as deploy-wide env and instead documented as tenant-held config/secrets. I also removed the broken package-level `deploy` script, demoted `docker-compose.prod.yml` to a local parity/reference file, and tightened `scripts/verify-s01-runtime-truth.sh` so future drift is caught automatically.

## Verification

- Passed `bash scripts/verify-s01-runtime-truth.sh`
- Passed `npm test -- --runInBand --runTestsByPath tests/runtime-health-diagnostics.test.js tests/runtime-ingress-contract.test.js`
- Ran targeted manual review with:
  - `rg -n '/admin/|/webhook/:tenantSlug/form|/webhook/form' README.md`
  - `rg -n '/admin/|/webhook/:tenantSlug/form|/webhook/form' docs/railway-runbook.md`
- Confirmed README/runbook examples use `/admin/*` and the tenant-scoped form ingress as the primary path, with legacy unscoped aliases mentioned only as migration/rollback compatibility

## Diagnostics

- `README.md` now points operators first to `GET /health`, `GET /admin/runtime/diagnostics`, and `bash scripts/test-webhook.sh`
- `docs/railway-runbook.md` is the durable deploy/rollback/support reference for Railway
- `scripts/verify-s01-runtime-truth.sh` now fails on missing shared env keys, package deploy drift, stale smoke/doc references, or compose surfaces pretending to be production truth

## Deviations

- None

## Known Issues

- `docker-compose.prod.yml` still exists because the repo already referenced it, but it is now explicitly marked as a local parity/reference surface rather than a supported production orchestrator

## Files Created/Modified

- `README.md` — rewrote the top-level deploy/runtime/smoke/operator guidance around Railway single-service truth
- `docs/railway-runbook.md` — added the operator runbook for deploy, rollback, support, and post-deploy checks
- `config/.env.example` — reduced the env template to shared runtime config and documented tenant-held provider secrets by comment only
- `docker-compose.prod.yml` — demoted the file to local parity/reference use and removed the missing env-file dependency
- `package.json` — removed the broken `deploy` script and kept the Railway-specific deploy surface
- `scripts/verify-s01-runtime-truth.sh` — tightened the repo drift checks to enforce the new README/runbook/env/package contract
- `.gsd/DECISIONS.md` — recorded the shared-vs-tenant config boundary and compose demotion decision
