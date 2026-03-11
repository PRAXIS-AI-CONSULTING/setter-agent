---
id: T01
parent: S01
milestone: M001
provides:
  - Red contract tests and a CI-friendly verifier that define the S01 runtime/deploy truth boundary
key_files:
  - tests/runtime-health-diagnostics.test.js
  - tests/runtime-ingress-contract.test.js
  - scripts/verify-s01-runtime-truth.sh
  - package.json
  - package-lock.json
key_decisions:
  - Use in-process HTTP contract tests with Supertest so the Express runtime can be exercised from Jest without starting an external server.
patterns_established:
  - Define slice truth first with intentionally red contract tests plus a drift verifier before changing runtime or docs.
observability_surfaces:
  - tests/runtime-health-diagnostics.test.js
  - tests/runtime-ingress-contract.test.js
  - bash scripts/verify-s01-runtime-truth.sh
duration: 45m
verification_result: passed
completed_at: 2026-03-11
blocker_discovered: false
---

# T01: Lock the slice with red contract tests and a verifier

**Added failing runtime contract coverage and a repo verifier that expose the exact S01 drift still to fix.**

## What Happened

Added `supertest` as the minimal in-process HTTP harness, then wrote two Jest contract suites that exercise the real Express runtime seam with mocked dependencies. `tests/runtime-health-diagnostics.test.js` locks the intended `/health` and admin diagnostics contract: structured dependency truth, degraded reasons, and a redacted admin-only runtime surface. `tests/runtime-ingress-contract.test.js` locks the sanctioned tenant-scoped form ingress, proves the unscoped route stays off by default, and defines the missing migration-only signaling expected from legacy aliases.

Added `scripts/verify-s01-runtime-truth.sh` as a CI-friendly drift checker over checked-in repo surfaces. It currently fails on the exact doc/env/smoke/deploy mismatches the slice plans to fix next: missing `LEGACY_TENANT_SLUG` in the env template, README drift away from Railway-first truth, the unscoped smoke helper path, the missing deploy script target, the missing docker env file, and the missing Railway runbook.

## Verification

- Ran `npm test -- --runInBand --runTestsByPath tests/runtime-health-diagnostics.test.js tests/runtime-ingress-contract.test.js || true`
  - Expected red failures observed:
    - `/health` incorrectly reports Supabase healthy when the query returns an error payload
    - `/admin/runtime` does not exist yet (404 instead of the expected redacted diagnostics surface)
    - `/health` returns flat booleans instead of structured degraded dependency reasons
    - legacy unscoped `/webhook/form` alias does not declare migration-only mode via response headers
  - Passing guard assertions observed:
    - tenant-scoped `POST /webhook/:tenantSlug/form` works through the real runtime seam
    - unscoped `/webhook/form` is disabled by default when `LEGACY_TENANT_SLUG` is absent
- Ran `bash scripts/verify-s01-runtime-truth.sh || true`
  - Expected red verifier output observed with 10 contract drift failures across env/docs/smoke/deploy surfaces.

## Diagnostics

Future agents can re-run:

- `npm test -- --runInBand --runTestsByPath tests/runtime-health-diagnostics.test.js tests/runtime-ingress-contract.test.js`
- `bash scripts/verify-s01-runtime-truth.sh`

Those failures now identify the exact missing S01 contract edges: truthful dependency reporting, the missing admin diagnostics endpoint, missing degraded failure reasons, missing legacy-mode signaling, and repo drift across Railway/env/docs/smoke/package surfaces.

## Deviations

None.

## Known Issues

- `tests/runtime-health-diagnostics.test.js` is intentionally red until T02 implements structured health truth and the admin runtime diagnostics route.
- `tests/runtime-ingress-contract.test.js` still has one intentional red assertion until T03 makes legacy aliases explicitly migration-only.
- `scripts/verify-s01-runtime-truth.sh` is intentionally red until T03/T04 fix the smoke helper, Railway-first docs, env template, and broken deploy/package surfaces.

## Files Created/Modified

- `tests/runtime-health-diagnostics.test.js` — red contract tests for truthful health status, degraded reasons, and a redacted admin diagnostics surface.
- `tests/runtime-ingress-contract.test.js` — contract tests for tenant-scoped form ingress and the legacy-route behavior boundary.
- `scripts/verify-s01-runtime-truth.sh` — executable verifier for Railway/env/docs/smoke/package drift.
- `package.json` — added `supertest` as the minimal in-process HTTP test helper.
- `package-lock.json` — lockfile update for the new test dependency.
