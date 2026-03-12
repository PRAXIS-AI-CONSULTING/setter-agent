---
id: T04
parent: S03
milestone: M001
provides:
  - Internal operator docs aligned to the authoritative packaging contract without changing the sanctioned proof path
key_files:
  - docs/internal-onboarding-checklist.md
  - docs/internal-ops-runbook.md
  - docs/internal-troubleshooting-matrix.md
  - tests/priority-vertical-packaging.test.js
  - .gsd/DECISIONS.md
  - .gsd/milestones/M001/slices/S03/S03-PLAN.md
key_decisions:
  - D022: Internal operator docs stay subordinate to INDUSTRY_PROFILES.md while preserving the S02 proof path
patterns_established:
  - Close packaging drift by making internal docs cite the same top-level contract and by asserting that boundary in repo-level contract tests
observability_surfaces:
  - INDUSTRY_PROFILES.md
  - docs/internal-onboarding-checklist.md
  - docs/internal-ops-runbook.md
  - docs/internal-troubleshooting-matrix.md
  - npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js tests/operational-onboarding-support-pack.test.js
  - bash scripts/verify-s01-runtime-truth.sh
duration: 25m
verification_result: passed
completed_at: 2026-03-11T22:46:33-03:00
blocker_discovered: false
---

# T04: Align internal operator docs to the same packaging boundary and close verification

**Aligned the internal onboarding/runbook/troubleshooting docs to `INDUSTRY_PROFILES.md`, locked that boundary in the S03 contract suite, and closed the full slice verification set without changing the sanctioned operator proof path.**

## What Happened

T04 finished the last packaging-drift gap: the internal operator pack.

First, `docs/internal-onboarding-checklist.md`, `docs/internal-ops-runbook.md`, and `docs/internal-troubleshooting-matrix.md` now all start by routing operators to `INDUSTRY_PROFILES.md` as the repo-level packaging contract. Each doc now states explicitly that the active M001 package is Meta + HubSpot + Calendly for `dental`, `med_spa`, and `real_estate`.

Next, those same docs now label everything outside that path honestly. They call out supported-but-secondary providers/wedges as non-default work, and they mark unscoped `/webhook/*` aliases as migration-only legacy ingress instead of letting legacy proof paths creep back in by implication.

Crucially, the sanctioned operational proof path did not change. The docs still route operators through the existing helper-driven lifecycle plus `bash scripts/test-webhook.sh`, `GET /health`, and `GET /admin/runtime/diagnostics` as the only supported proof surfaces.

Finally, `tests/priority-vertical-packaging.test.js` now asserts the internal docs also point to `INDUSTRY_PROFILES.md`, name the active wedges and primary stack, and keep secondary/legacy boundaries explicit. `.gsd/DECISIONS.md` records that internal docs are now subordinate to the same packaging contract, and `S03-PLAN.md` marks the slice’s final task complete.

## Verification

Passed:
- `npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js tests/operational-onboarding-support-pack.test.js`
- `bash scripts/verify-s01-runtime-truth.sh`

This confirms:
- the new internal-doc packaging assertions are green
- active-wedge runtime prompt/qualification/scoring coverage still passes
- the inherited S02 operator-pack contract still passes unchanged
- the inherited S01 runtime/deploy truth still passes unchanged

## Diagnostics

- Read `INDUSTRY_PROFILES.md` first to inspect the authoritative active-package vs secondary vs migration-only boundary.
- Read `docs/internal-onboarding-checklist.md`, `docs/internal-ops-runbook.md`, and `docs/internal-troubleshooting-matrix.md` to inspect the operator-facing wording now bound to that contract.
- Re-run `npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js` to localize future packaging drift in internal docs or other package surfaces.
- Re-run `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js` plus `bash scripts/verify-s01-runtime-truth.sh` if a future wording change risks breaking the sanctioned operator proof path.

## Deviations

None.

## Known Issues

None.

## Files Created/Modified

- `docs/internal-onboarding-checklist.md` — now routes onboarding operators through `INDUSTRY_PROFILES.md` and labels secondary/legacy boundaries explicitly
- `docs/internal-ops-runbook.md` — now states the active M001 package and preserves the helper → smoke → health → diagnostics proof path
- `docs/internal-troubleshooting-matrix.md` — now ties troubleshooting guidance to the same package boundary and migration-only ingress warning
- `tests/priority-vertical-packaging.test.js` — adds internal-doc contract coverage for active-package, secondary-support, and legacy-ingress wording
- `.gsd/DECISIONS.md` — records the internal-doc packaging-contract decision
- `.gsd/milestones/M001/slices/S03/S03-PLAN.md` — marks T04 complete
