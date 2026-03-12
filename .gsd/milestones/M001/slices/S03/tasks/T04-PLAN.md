---
estimated_steps: 4
estimated_files: 4
---

# T04: Align internal operator docs to the same packaging boundary and close verification

**Slice:** S03 — Priority vertical packaging
**Milestone:** M001

## Description

Bring the S02 onboarding/support pack into the same honest packaging boundary without changing its sanctioned operational proof path. This task ensures the internal docs reinforce the active wedge and support tiers, while the inherited S01/S02 verification still passes unchanged.

## Steps

1. Update `docs/internal-onboarding-checklist.md`, `docs/internal-ops-runbook.md`, and `docs/internal-troubleshooting-matrix.md` so they point operators to the new support-tier contract and explicitly state that Meta + HubSpot + Calendly for `dental`, `med_spa`, and `real_estate` is the active M001 package.
2. Keep the sanctioned operational proof path unchanged: helper-driven tenant lifecycle, `bash scripts/test-webhook.sh`, `GET /health`, and `GET /admin/runtime/diagnostics` remain the only supported proof surfaces.
3. Add or tighten the S03 contract assertions that cover the internal docs so parity claims for secondary providers/wedges and legacy ingress cannot creep back in through support documentation.
4. Run the full slice verification set and confirm S03 closes without regressing S01/S02 deploy and operator truth.

## Must-Haves

- [ ] Internal onboarding/support docs reinforce the same active-wedge and support-tier story as the public/reference packaging surfaces.
- [ ] S03 finishes with both the new packaging contract and the inherited S01/S02 verification still passing.

## Verification

- `npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js tests/operational-onboarding-support-pack.test.js`
- `bash scripts/verify-s01-runtime-truth.sh`

## Observability Impact

- Signals added/changed: internal-doc contract coverage for support-tier honesty, plus preserved S01/S02 diagnostic surface references.
- How a future agent inspects this: read the internal docs and rerun `npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js tests/operational-onboarding-support-pack.test.js` plus `bash scripts/verify-s01-runtime-truth.sh`.
- Failure state exposed: whether packaging drift re-entered through operator-facing docs or broke a previously validated operational surface.

## Inputs

- `INDUSTRY_PROFILES.md` and `README.md` — authoritative packaging contract produced in T03.
- `docs/internal-onboarding-checklist.md`, `docs/internal-ops-runbook.md`, `docs/internal-troubleshooting-matrix.md` — operator-pack docs that must be realigned, not replaced.
- `tests/operational-onboarding-support-pack.test.js` and `bash scripts/verify-s01-runtime-truth.sh` — inherited proof surfaces that must remain green.
- `.gsd/milestones/M001/slices/S01/S01-SUMMARY.md` and `.gsd/milestones/M001/slices/S02/S02-SUMMARY.md` — forward intelligence on what operational truth cannot be broken while repackaging.

## Expected Output

- `docs/internal-onboarding-checklist.md` — active-wedge-aware onboarding checklist.
- `docs/internal-ops-runbook.md` — operator runbook aligned to the packaged wedge and honest secondary-support language.
- `docs/internal-troubleshooting-matrix.md` — troubleshooting matrix aligned to the same package contract.
- `tests/priority-vertical-packaging.test.js` — final contract coverage for internal-doc packaging truth.
