---
id: T04
parent: S02
milestone: M001
provides:
  - Checked-in onboarding, lifecycle, and troubleshooting docs that turn the S02 helper and payload pack into one operator-safe path
key_files:
  - docs/internal-onboarding-checklist.md
  - docs/internal-ops-runbook.md
  - docs/internal-troubleshooting-matrix.md
  - README.md
  - .gsd/DECISIONS.md
  - .gsd/PROJECT.md
key_decisions:
  - D017 treats `bash scripts/test-webhook.sh`, `GET /health`, `GET /admin/runtime/diagnostics`, and redacted helper output as the only supported onboarding/support proof path.
patterns_established:
  - Internal operator docs must route create, update, deactivate, smoke, and troubleshooting through the same checked-in proof surfaces the tests verify.
  - Support handoffs should use redacted helper output plus health/diagnostics summaries, never raw tenant detail or archive-only stats/history views.
observability_surfaces:
  - docs/internal-onboarding-checklist.md
  - docs/internal-ops-runbook.md
  - docs/internal-troubleshooting-matrix.md
  - npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js
  - bash scripts/verify-s01-runtime-truth.sh
duration: 45m
verification_result: passed
completed_at: 2026-03-11T22:04:06-03:00
blocker_discovered: false
---

# T04: Publish the onboarding checklist and support runbooks

**Published the internal operator pack for create/update/deactivate, smoke, inspection, and support so the full S02 operational contract now passes.**

## What Happened

Created three checked-in docs:
- `docs/internal-onboarding-checklist.md` as the shortest-path onboarding flow from payload selection through helper create, smoke, `/health`, `/admin/runtime/diagnostics`, and handoff
- `docs/internal-ops-runbook.md` as the canonical lifecycle procedure for create, update, rollback, and deactivate, including the fetch-current → deep-merge → full `PUT` rule
- `docs/internal-troubleshooting-matrix.md` as the support routing guide that sends operators to `bash scripts/test-webhook.sh`, `GET /health`, and `GET /admin/runtime/diagnostics`

Updated `README.md` to link the full operator pack, the sanctioned helper, and the four checked-in payload starters without regressing the S01 Railway/runtime truth.

Also updated `.gsd/DECISIONS.md` with D017 so downstream work has an explicit record that raw `GET /admin/tenants/:id` and archive-only stats/history views are not supported proof surfaces, and refreshed `.gsd/PROJECT.md` because S02 is now complete and the project state had drifted.

## Verification

Passed:
- `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js`
- `bash scripts/verify-s01-runtime-truth.sh`

Those checks prove the new docs and README now mention:
- `scripts/admin/manage-tenant.js`
- `bash scripts/test-webhook.sh`
- `/health`
- `/admin/runtime/diagnostics`
- the active wedge payload starters
- the required warnings about raw tenant-detail handoffs, partial nested updates, and archive-only proof surfaces

## Diagnostics

Future agents can inspect this work by:
- reading `docs/internal-onboarding-checklist.md` for the shortest-path create → smoke → inspect → handoff flow
- reading `docs/internal-ops-runbook.md` for the full create/update/deactivate procedure and rollback notes
- reading `docs/internal-troubleshooting-matrix.md` for symptom-to-surface routing
- rerunning `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js`
- rerunning `bash scripts/verify-s01-runtime-truth.sh`

## Deviations

- Updated `.gsd/PROJECT.md` in the same task because this was the slice-closing task and the current-state doc was stale once the operator pack shipped.

## Known Issues

- None.

## Files Created/Modified

- `docs/internal-onboarding-checklist.md` — short operator checklist for create, smoke, inspect, and handoff.
- `docs/internal-ops-runbook.md` — canonical lifecycle runbook for create, update, rollback, and deactivate.
- `docs/internal-troubleshooting-matrix.md` — troubleshooting matrix routing support to the sanctioned proof surfaces.
- `README.md` — linked the operator pack, helper, and payload starters while preserving S01 runtime truth.
- `.gsd/DECISIONS.md` — appended D017 documenting the supported proof path and unsafe support surfaces.
- `.gsd/PROJECT.md` — updated current project state to reflect that S02 is complete.
