---
id: T04
parent: S04
milestone: M001
provides:
  - Repo-wide Railway proof-pack doc wiring plus fast verification for cross-links, blocked-state wording, and lifecycle-proof requirements
key_files:
  - README.md
  - docs/railway-runbook.md
  - docs/internal-onboarding-checklist.md
  - docs/internal-ops-runbook.md
  - docs/internal-troubleshooting-matrix.md
  - tests/helpers/railway-production-proof-pack-fixtures.js
  - scripts/verify-s04-railway-proof-pack.sh
key_decisions:
  - D028: enforce one shared README/runbook/operator-doc path into the Railway proof checklist, stable bundle, and verifier
patterns_established:
  - Treat README, Railway, onboarding, ops, troubleshooting, Jest fixtures, and the fast verifier as one shared proof-pack contract so doc drift fails before a live Railway run
observability_surfaces:
  - docs/internal-railway-proof-checklist.md
  - artifacts/railway-proof/latest/
  - bash scripts/verify-s04-railway-proof-pack.sh
  - npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js
duration: 35m
verification_result: passed
completed_at: 2026-03-12
blocker_discovered: false
---

# T04: Wire the proof contract through Railway and operator docs

**Wired README, Railway, onboarding, ops, and troubleshooting docs into one Railway proof-pack path and made the fast verifier fail on doc drift too.**

## What Happened

I updated every operator-facing entry point so S04 live proof now routes through the same checked-in contract: `docs/internal-railway-proof-checklist.md` → `artifacts/railway-proof/latest/` → `bash scripts/verify-s04-railway-proof-pack.sh`.

Concretely:
- `README.md` now exposes the Railway proof pack alongside the existing operator pack and states that a `200` webhook response alone is not production proof.
- `docs/railway-runbook.md` now has an S04 proof-pack section that points operators to the checklist, bundle, verifier, provider-side confirmation rule, restart/re-smoke step, rollback evidence, and blocked-state handoff.
- `docs/internal-onboarding-checklist.md` now escalates live production proof into the proof pack instead of ad hoc notes.
- `docs/internal-ops-runbook.md` now tells operators to keep proof claims inside the packaged wedge, record blocked states honestly, and require provider confirmation plus restart/re-smoke and rollback evidence.
- `docs/internal-troubleshooting-matrix.md` now includes explicit rows for shareable Railway proof requests and for blocked live-proof situations.
- `tests/helpers/railway-production-proof-pack-fixtures.js` now freezes stronger repo-doc requirements so missing cross-links, missing `200 is not enough` wording, missing restart/re-smoke or rollback guidance, and missing blocked-state wording fail the contract suite.
- `scripts/verify-s04-railway-proof-pack.sh` now checks the same repo-doc contracts in addition to the artifact bundle, so the fast verifier and Jest suite stay aligned.

I also appended D028 to `.gsd/DECISIONS.md` to record that proof-pack doc wiring is now part of the enforced contract, not tribal knowledge.

## Verification

Passed:
- `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js`
- `bash scripts/verify-s04-railway-proof-pack.sh`
- `bash scripts/verify-s01-runtime-truth.sh`

Behavior confirmed:
- The S04 Jest suite is fully green.
- The fast S04 verifier now validates both the artifact bundle and the cross-linked repo docs.
- The existing S01 runtime-truth verifier still passes after the README/runbook updates.

## Diagnostics

Future agents should inspect this work in this order:
1. Read `README.md` or `docs/railway-runbook.md` for the top-level proof-pack entry point.
2. Follow `docs/internal-railway-proof-checklist.md` for the live Railway proof procedure.
3. Inspect `artifacts/railway-proof/latest/summary.md` for blocked vs success state.
4. Run `bash scripts/verify-s04-railway-proof-pack.sh` for the fast bundle + doc wiring check.
5. Run `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js` if deeper contract detail is needed.

## Deviations

None.

## Known Issues

- S04 static proof-pack wiring is complete, but the slice still needs T05: a real Railway proof run or a refreshed truthful blocker bundle tied to actual live access/credentials.

## Files Created/Modified

- `README.md` — added the Railway proof-pack entry point and explicit proof requirements.
- `docs/railway-runbook.md` — added the S04 proof-pack section with checklist, bundle, verifier, restart/re-smoke, rollback, and blocked-state guidance.
- `docs/internal-onboarding-checklist.md` — added Railway live-proof escalation guidance.
- `docs/internal-ops-runbook.md` — added proof-pack escalation rules and packaged-boundary reminders.
- `docs/internal-troubleshooting-matrix.md` — added proof-request and blocked-proof troubleshooting rows.
- `tests/helpers/railway-production-proof-pack-fixtures.js` — tightened repo-doc contract checks.
- `scripts/verify-s04-railway-proof-pack.sh` — extended the fast verifier to check repo-doc wiring alongside artifact integrity.
- `.gsd/DECISIONS.md` — appended D028 documenting proof-pack doc wiring enforcement.
