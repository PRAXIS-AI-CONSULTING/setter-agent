---
estimated_steps: 4
estimated_files: 7
---

# T04: Wire the proof contract through Railway and operator docs

**Slice:** S04 — Railway production proof
**Milestone:** M001

## Description

Make the proof pack discoverable and consistent across the repo. This task updates README, Railway, onboarding, ops, and troubleshooting docs so every sanctioned path points to the same checklist, artifact bundle, verifier, restart/re-smoke rule, and rollback evidence flow.

## Steps

1. Update `README.md` and `docs/railway-runbook.md` to introduce the S04 Railway proof pack, its artifact path, verifier command, and the rule that success requires more than a 200 webhook response.
2. Extend `docs/internal-onboarding-checklist.md`, `docs/internal-ops-runbook.md`, and `docs/internal-troubleshooting-matrix.md` so live proof escalates into the new checklist and artifact bundle instead of ad hoc notes.
3. Tighten `tests/railway-production-proof-pack.test.js` and `scripts/verify-s04-railway-proof-pack.sh` until the static repo contract catches missing cross-links, missing rollback/restart steps, or broadened support claims.
4. Run the full static verification set and confirm the repo now exposes one coherent S04 proof path without needing live credentials yet.

## Must-Haves

- [ ] All operator-facing docs route live proof through the same checklist, artifact path, verifier, restart/re-smoke step, and rollback evidence step.
- [ ] The updated docs preserve the honest support boundary: packaged wedge only, provider-side confirmation required, and blocked-state wording when Railway or tenant-held live credentials are missing.

## Verification

- `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js`
- `bash scripts/verify-s04-railway-proof-pack.sh`
- `bash scripts/verify-s01-runtime-truth.sh`

## Observability Impact

- Signals added/changed: none in runtime; this task makes the proof inspection surfaces discoverable and keeps the verifier aligned with the documented workflow.
- How a future agent inspects this: start from README or Railway/internal ops docs, then follow the linked checklist, verifier, and artifact bundle.
- Failure state exposed: doc/verifier failures show whether the repo has drifted away from the sanctioned proof pack before anyone wastes time on a live Railway run.

## Inputs

- T02 checklist and patch — canonical live-proof flow and extra tenant-held inputs.
- T03 bundle and verifier — stable artifact path and machine-checkable bundle contract.
- Existing Railway/onboarding/support docs from S01/S02 — current operator surfaces that must now route into S04 without contradiction.

## Expected Output

- `README.md`, `docs/railway-runbook.md`, `docs/internal-onboarding-checklist.md`, `docs/internal-ops-runbook.md`, `docs/internal-troubleshooting-matrix.md` — aligned documentation for the Railway proof pack.
- `tests/railway-production-proof-pack.test.js` and `scripts/verify-s04-railway-proof-pack.sh` — green static verification for the full checked-in proof contract.
