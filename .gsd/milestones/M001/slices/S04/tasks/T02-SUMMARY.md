---
id: T02
parent: S04
milestone: M001
provides:
  - Canonical Railway live-proof checklist that reuses the S02 helper, Railway runtime truth surfaces, and sanctioned smoke path
  - Minimal tenant-held live-proof patch for WhatsApp and Calendly verification inputs layered on top of the S02 starter payloads
key_files:
  - docs/internal-railway-proof-checklist.md
  - docs/internal/payloads/tenant-railway-proof-patch.json
  - .gsd/DECISIONS.md
  - .gsd/milestones/M001/slices/S04/S04-PLAN.md
key_decisions:
  - D026: Keep the Railway live-proof patch as a small tenant-held delta applied after the S02 starter and treat deploy-wide fallback envs as compatibility-only.
patterns_established:
  - S04 live proof now starts with starter payload -> helper-driven patch -> Railway deploy -> /health -> /admin/runtime/diagnostics -> scripts/test-webhook.sh -> provider confirmations -> restart/re-smoke -> rollback evidence.
observability_surfaces:
  - docs/internal-railway-proof-checklist.md
  - docs/internal/payloads/tenant-railway-proof-patch.json
  - npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js
  - bash scripts/verify-s01-runtime-truth.sh
  - bash scripts/verify-s04-railway-proof-pack.sh
duration: 30m
verification_result: partial
completed_at: 2026-03-12T00:49:38-03:00
blocker_discovered: false
---

# T02: Publish the Railway proof checklist and live-proof tenant patch

**Published the canonical Railway live-proof checklist and the minimal tenant-held proof patch that extend the S02 operator flow without inventing a second path.**

## What Happened

Added `docs/internal-railway-proof-checklist.md` as the operator entrypoint for S04. The checklist now anchors the live-proof run to the existing sanctioned surfaces instead of ad hoc steps:

- `scripts/admin/manage-tenant.js` for tenant create/update
- `docs/railway-runbook.md` for deploy/restart order
- `GET /health` and `GET /admin/runtime/diagnostics` for runtime truth
- `bash scripts/test-webhook.sh` for the sanctioned form smoke
- `artifacts/railway-proof/latest/` plus `scripts/verify-s04-railway-proof-pack.sh` as the stable proof bundle target

The checklist makes the non-negotiable proof rules explicit:

- a `200` form response alone is not production proof
- provider-side confirmation is required for WhatsApp, HubSpot, and Calendly
- restart and re-smoke must use fresh request ids
- rollback evidence must be recorded
- missing Railway/provider prerequisites must be captured as a blocked or not-executed handoff rather than a fake-green summary
- deploy-wide fallback envs are compatibility paths only, not the canonical proof path

Added `docs/internal/payloads/tenant-railway-proof-patch.json` as the minimal live-proof delta layered on top of the S02 starter payloads. The patch pins the proof run to `meta` + `hubspot` + `calendly` and adds tenant-held placeholders for the extra verification inputs the runtime reads today:

- `secrets.whatsapp_webhook_verify_token`
- `secrets.calendly_webhook_signing_key`

Appended D026 to `.gsd/DECISIONS.md` so later tasks inherit the rule that proof-only deltas stay tenant-held and starter-first.

## Verification

Ran:

- `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js || true`
- `bash scripts/verify-s04-railway-proof-pack.sh || true`
- `bash scripts/verify-s01-runtime-truth.sh`

Results:

- The S04 contract suite now passes the checklist contract and patch contract.
- The remaining contract failures point at the expected next-task gaps:
  - missing `artifacts/railway-proof/latest/`
  - missing `artifacts/railway-proof/latest/summary.md`
  - missing `artifacts/railway-proof/latest/proof-timeline.md`
  - missing S04 proof-pack wiring in `README.md` and, by implication, the remaining repo docs covered in T04
- `bash scripts/verify-s04-railway-proof-pack.sh || true` still fails with `No such file or directory`, which is expected because T03 has not created the verifier yet.
- `bash scripts/verify-s01-runtime-truth.sh` passed, confirming the inherited Railway/runtime baseline still holds.

## Diagnostics

Future inspection path:

1. Read `docs/internal-railway-proof-checklist.md`
2. Apply `docs/internal/payloads/tenant-railway-proof-patch.json` with `node scripts/admin/manage-tenant.js update`
3. Re-run `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js`
4. Build the missing bundle/verifier in T03, then wire repo docs in T04

The contract suite now cleanly isolates the unfinished work to the artifact bundle and repo-doc wiring instead of the checklist/patch surfaces.

## Deviations

None.

## Known Issues

- `scripts/verify-s04-railway-proof-pack.sh` does not exist yet, so the slice-level verifier still fails at the shell level until T03.
- `README.md`, `docs/railway-runbook.md`, `docs/internal-onboarding-checklist.md`, `docs/internal-ops-runbook.md`, and `docs/internal-troubleshooting-matrix.md` are not yet wired to the S04 proof pack; T04 still needs to land that repo-doc closure.
- `artifacts/railway-proof/latest/` does not exist yet, so the proof bundle contract remains intentionally red until T03.

## Files Created/Modified

- `docs/internal-railway-proof-checklist.md` — canonical Railway live-proof checklist for the packaged wedge, including provider confirmation, restart/re-smoke, rollback, blocked-state, and redaction rules.
- `docs/internal/payloads/tenant-railway-proof-patch.json` — minimal tenant-held proof patch layered on top of the S02 starter payloads.
- `.gsd/DECISIONS.md` — appended D026 to lock the starter-first, tenant-held live-proof patch pattern.
- `.gsd/milestones/M001/slices/S04/S04-PLAN.md` — marked T02 complete.
