---
id: T02
parent: S02
milestone: M001
provides:
  - Operator-safe tenant admin CLI for create, update, and deactivate flows with full-object update protection and structured redacted output
key_files:
  - scripts/admin/manage-tenant.js
  - tests/operational-onboarding-support-pack.test.js
key_decisions:
  - Kept the helper as a thin wrapper over the existing admin API and enforced D014 in the CLI itself: fetch current tenant, deep-merge nested config/secrets locally, then send one full PUT.
patterns_established:
  - Operator CLIs should emit structured JSON for both success and failure, with recursive secret redaction so outputs are safe to hand off in support threads.
observability_surfaces:
  - node scripts/admin/manage-tenant.js --help
  - npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js -t helper
  - structured helper error codes: missing_env, missing_file, invalid_json, fetch_failed, http_error, merge_error
  - bash scripts/verify-s01-runtime-truth.sh
duration: 45m
verification_result: partial
completed_at: 2026-03-11T20:51:55-03:00
blocker_discovered: false
---

# T02: Ship a safe tenant admin helper

**Shipped `scripts/admin/manage-tenant.js` as the sanctioned create/update/deactivate CLI with redacted JSON output, dry-run previews, and safe full-object tenant updates.**

## What Happened

Built `scripts/admin/manage-tenant.js` as a Node CLI with discoverable `--help` output and explicit `create`, `update`, and `deactivate` commands.

The helper now:

- requires `ADMIN_API_BASE_URL` and `ADMIN_API_KEY` for every mutating/preview command
- validates command shape (`--payload`, `--tenant-id`) before running
- returns machine-readable JSON failures instead of stack traces for missing env, missing files, invalid JSON, fetch failures, merge failures, and admin HTTP failures
- redacts secrets recursively in normal output and dry-run previews so create/update/deactivate results are shareable with operators
- wraps `POST /admin/tenants` for create
- wraps `DELETE /admin/tenants/:id` for deactivate
- enforces the safe update path for `PUT /admin/tenants/:id` by fetching the current tenant first, deep-merging explicit `config` and `secrets` changes locally, and sending the full merged object back to the live admin API

Extended `tests/operational-onboarding-support-pack.test.js` so T02 now has direct contract proof for:

- helper `--help`
- successful create/update/deactivate flows against the mock admin API
- update fetch-before-put ordering and nested config/secret preservation
- dry-run redaction without mutation
- structured `missing_file`, `invalid_json`, and `http_error` failure signals in addition to the original `missing_env` proof

## Verification

Passed:

- `node scripts/admin/manage-tenant.js --help`
- `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js -t helper`
- `bash scripts/verify-s01-runtime-truth.sh`

Partial slice check:

- `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js` now passes both helper tests and still fails only on the expected remaining S02 work:
  - missing `docs/internal/payloads/`
  - missing README/internal operator-doc coverage from T03/T04

## Diagnostics

Future agents can inspect the shipped helper without touching runtime state by using:

- `node scripts/admin/manage-tenant.js --help`
- `node scripts/admin/manage-tenant.js <command> ... --dry-run`

Failure inspection surfaces are now stable JSON objects keyed by action/target and `error.code`, notably:

- `missing_env`
- `missing_file`
- `invalid_json`
- `fetch_failed`
- `http_error`
- `merge_error`

Successful runs and dry-runs emit structured JSON with redacted request/response previews, so support handoffs can include the helper output without leaking tenant secrets or the admin key.

## Deviations

None.

## Known Issues

- The full S02 operational suite is still intentionally red until T03 ships the payload starters and T04 publishes the operator-pack docs/README links.

## Files Created/Modified

- `scripts/admin/manage-tenant.js` — new operator-safe tenant admin helper with create/update/deactivate commands, dry-run mode, deep-merge update protection, and structured redacted JSON output.
- `tests/operational-onboarding-support-pack.test.js` — expanded helper contract coverage for dry-run behavior and structured missing-file/invalid-json/http-error diagnostics.
- `.gsd/milestones/M001/slices/S02/tasks/T02-SUMMARY.md` — recorded implementation, verification, and remaining slice gaps for clean resumption.
