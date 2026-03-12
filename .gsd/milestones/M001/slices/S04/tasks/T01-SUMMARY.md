---
id: T01
parent: S04
milestone: M001
provides:
  - Failing Railway proof-pack contract coverage for the checklist, live-proof patch, stable artifact bundle, doc wiring, blocked-state semantics, and redaction boundaries
key_files:
  - tests/railway-production-proof-pack.test.js
  - tests/helpers/railway-production-proof-pack-fixtures.js
  - .gsd/milestones/M001/slices/S04/S04-PLAN.md
key_decisions:
  - Reused D023, D024, and D025 by encoding the S04 proof-pack path, required artifact bundle, and provider-confirmation plus restart/rollback rules as executable Jest assertions before implementation lands.
patterns_established:
  - Freeze the Railway proof pack with one contract suite that fails on missing checklist/patch/assets, fake-green blocked summaries, or unsafe artifact leakage.
observability_surfaces:
  - npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js
  - bash scripts/verify-s01-runtime-truth.sh
  - bash scripts/verify-s04-railway-proof-pack.sh
  - artifacts/railway-proof/latest/
duration: 40m
verification_result: partial
completed_at: 2026-03-12T00:43:53-03:00
blocker_discovered: false
---

# T01: Lock S04 with a Railway proof-pack contract suite

**Added a failing S04 contract suite and fixture pack that freeze the exact Railway proof checklist, live-proof patch, artifact bundle, blocked-state, and redaction requirements before the proof assets exist.**

## What Happened

Created `tests/helpers/railway-production-proof-pack-fixtures.js` to hold the S04 contract boundary in one place. The fixture file now enumerates:

- the exact required proof-bundle file set under `artifacts/railway-proof/latest/`
- mandatory summary keywords for Railway deploy, tenant slug, form smoke, WhatsApp, HubSpot, Calendly, booking confirmation, restart/re-smoke, rollback, and the single-service caveat
- the sanctioned helper/runtime/doc references the new checklist and later repo docs must contain
- blocked-state and redaction rules that reject unsafe artifacts

Created `tests/railway-production-proof-pack.test.js` as the failing regression suite for the full checked-in S04 proof pack. The suite now locks these future deliverables:

- `docs/internal-railway-proof-checklist.md`
- `docs/internal/payloads/tenant-railway-proof-patch.json`
- `artifacts/railway-proof/latest/summary.md`
- `artifacts/railway-proof/latest/deploy-context.json`
- `artifacts/railway-proof/latest/preflight-health.json`
- `artifacts/railway-proof/latest/preflight-runtime-diagnostics.json`
- `artifacts/railway-proof/latest/smoke-transcript.txt`
- `artifacts/railway-proof/latest/post-booking-runtime-diagnostics.json`
- `artifacts/railway-proof/latest/proof-timeline.md`
- later README / Railway / internal-doc wiring back to the same checklist, bundle path, and verifier

The test contract explicitly requires:

- the checklist to reuse `scripts/admin/manage-tenant.js`, `bash scripts/test-webhook.sh`, `/health`, and `/admin/runtime/diagnostics`
- provider-side confirmation wording for WhatsApp, HubSpot, and Calendly
- restart with fresh request IDs, re-smoke, rollback evidence, and blocked-state handling
- a live-proof patch that stays inside Meta + HubSpot + Calendly and keeps live-only inputs tenant-held
- a stable artifact bundle path with parseable JSON files and a canonical `summary.md`
- failure-path protection against fake green summaries and against leaking raw admin keys, bearer tokens, tenant secret values, or full phone numbers in proof artifacts

## Verification

Ran:

- `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js || true`
- `bash scripts/verify-s04-railway-proof-pack.sh`
- `bash scripts/verify-s01-runtime-truth.sh`
- inspected whether `artifacts/railway-proof/latest/summary.md` exists

Results:

- The new S04 suite failed as intended and the failures point at missing slice assets instead of accidental passes:
  - missing `docs/internal-railway-proof-checklist.md`
  - missing `docs/internal/payloads/tenant-railway-proof-patch.json`
  - missing `artifacts/railway-proof/latest/`
  - missing S04 proof-pack references in `README.md`
- `bash scripts/verify-s04-railway-proof-pack.sh` failed with `No such file or directory`, which is the expected current-state signal because T03 has not created the verifier yet.
- `bash scripts/verify-s01-runtime-truth.sh` passed, confirming the inherited S01 Railway/runtime baseline still holds while S04 stays intentionally red.
- `artifacts/railway-proof/latest/summary.md` is currently missing, which matches the expected T03 gap.

## Diagnostics

Primary inspection path for future agents:

- `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js`

That suite now localizes drift or missing work across:

- checklist presence/content: `docs/internal-railway-proof-checklist.md`
- live-proof patch shape: `docs/internal/payloads/tenant-railway-proof-patch.json`
- bundle completeness/redaction: `artifacts/railway-proof/latest/*`
- fake-green blocked-state handling: `artifacts/railway-proof/latest/summary.md`
- repo doc wiring: `README.md`, `docs/railway-runbook.md`, `docs/internal-onboarding-checklist.md`, `docs/internal-ops-runbook.md`, `docs/internal-troubleshooting-matrix.md`

Supporting baseline proof remains:

- `bash scripts/verify-s01-runtime-truth.sh`

## Deviations

None.

## Known Issues

- `tests/railway-production-proof-pack.test.js` is intentionally red until T02, T03, and T04 ship the checklist, patch, bundle, verifier, and doc wiring it names.
- `scripts/verify-s04-railway-proof-pack.sh` does not exist yet, so the slice-level verifier command currently fails at the shell level as expected.

## Files Created/Modified

- `tests/helpers/railway-production-proof-pack-fixtures.js` — reusable S04 contract fixtures for required bundle files, sanctioned proof references, summary/timeline checks, and artifact redaction boundaries.
- `tests/railway-production-proof-pack.test.js` — failing Railway proof-pack regression suite covering checklist, patch, artifact bundle, fake-green blocked-state rejection, redaction rules, and repo doc wiring.
- `.gsd/milestones/M001/slices/S04/S04-PLAN.md` — marked T01 complete.
