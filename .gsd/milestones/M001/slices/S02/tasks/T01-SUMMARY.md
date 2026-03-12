---
id: T01
parent: S02
milestone: M001
provides:
  - Failing operational proof for the S02 tenant helper, onboarding payload starters, and internal operator docs
key_files:
  - tests/operational-onboarding-support-pack.test.js
  - tests/helpers/onboarding-support-fixtures.js
key_decisions:
  - Reused D013 by freezing S02 behind one operational contract suite that spans the helper, payloads, and docs.
patterns_established:
  - Write the operational proof before helper/docs assets so future tasks can only ship by satisfying the locked contract.
observability_surfaces:
  - npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js
  - bash scripts/verify-s01-runtime-truth.sh
duration: 35m
verification_result: partial
completed_at: 2026-03-11T20:46:25-03:00
blocker_discovered: false
---

# T01: Lock S02 with an operational contract suite

**Added a failing contract suite and mock admin harness that pin S02 to a real helper CLI, checked-in payload starters, and operator-safe docs.**

## What Happened

Created `tests/helpers/onboarding-support-fixtures.js` with reusable tenant fixtures, a deep-merge helper, and a lightweight fake admin API that captures create/update/deactivate requests. The fixture data is shaped around the real repo constraints: tenant-held secrets, `booking` + `crm` config, and the partial-`PUT` footgun in `src/routes/admin.js`.

Created `tests/operational-onboarding-support-pack.test.js` to freeze the exact S02 contract before implementation lands. The suite now names and enforces these future deliverables:

- `scripts/admin/manage-tenant.js`
- `docs/internal/payloads/tenant-golden-path.json`
- `docs/internal/payloads/tenant-dental.json`
- `docs/internal/payloads/tenant-med_spa.json`
- `docs/internal/payloads/tenant-real_estate.json`
- `docs/internal-onboarding-checklist.md`
- `docs/internal-ops-runbook.md`
- `docs/internal-troubleshooting-matrix.md`
- README links back to the shipped operator pack

The helper contract explicitly requires:

- `--help` plus `create`, `update`, and `deactivate` flows
- redacted normal output
- fetch-current before `PUT /admin/tenants/:id`
- full-object nested preservation for `config` and `secrets`
- at least one structured missing-env failure signal so operators can detect broken setup without reading logs

The payload/doc contract explicitly requires:

- a checked-in golden-path starter plus `dental`, `med_spa`, and `real_estate`
- tenant-held secret fields for the sanctioned smoke path
- `/health`, `GET /admin/runtime/diagnostics`, and `scripts/test-webhook.sh` in the internal docs
- warnings against raw `GET /admin/tenants/:id` handoffs, partial nested update behavior, and archive-only `/admin/tenants/:id/stats` proof

## Verification

Ran:

- `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js || true`
- `bash scripts/verify-s01-runtime-truth.sh`

Results:

- The new S02 suite failed as intended and the failures were specific to missing slice assets instead of accidental passes:
  - missing `scripts/admin/manage-tenant.js`
  - missing `docs/internal/payloads/`
  - missing README/internal-doc operator-pack coverage
- `bash scripts/verify-s01-runtime-truth.sh` passed, confirming the S01 runtime truth baseline still holds while S02 stays intentionally red.

## Diagnostics

Primary inspection path for future agents:

- `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js`

That test file now fails with contract-specific messages pointing at:

- helper missing/drift: `scripts/admin/manage-tenant.js`
- onboarding payload pack missing/drift: `docs/internal/payloads/*`
- operator-doc drift: README and internal-doc assertions for smoke, diagnostics, raw-tenant warnings, and archive-only surfaces

Supporting baseline proof remains:

- `bash scripts/verify-s01-runtime-truth.sh`
- `bash scripts/test-webhook.sh --dry-run --tenant <slug>`
- `GET /health`
- `GET /admin/runtime/diagnostics`

## Deviations

None.

## Known Issues

- `tests/operational-onboarding-support-pack.test.js` is intentionally red until T02/T04 ship the helper, payloads, and docs it names.
- The doc contract currently fails first on missing README/internal-pack references because those assets are not published yet.

## Files Created/Modified

- `tests/helpers/onboarding-support-fixtures.js` — reusable fake admin API boundary and sample tenant records for create/update/deactivate helper proof.
- `tests/operational-onboarding-support-pack.test.js` — failing operational contract for the S02 helper CLI, payload starter set, redaction behavior, failure-path output, and operator-doc safety rules.
- `.gsd/milestones/M001/slices/S02/S02-PLAN.md` — marked T01 complete.
