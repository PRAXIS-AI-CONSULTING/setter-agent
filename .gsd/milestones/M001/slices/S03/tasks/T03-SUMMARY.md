---
id: T03
parent: S03
milestone: M001
provides:
  - Authoritative support-tier packaging contract plus demoted legacy reference surfaces
key_files:
  - INDUSTRY_PROFILES.md
  - README.md
  - config/client-config.json
  - config/client-config.example.json
  - PRD-setter-agent.md
  - .gsd/DECISIONS.md
key_decisions:
  - D021: Keep INDUSTRY_PROFILES.md authoritative and treat client-config samples plus the PRD as reference-only/historical surfaces
patterns_established:
  - Route public packaging language and legacy reference artifacts through one top-level contract to stop wedge/provider drift
observability_surfaces:
  - INDUSTRY_PROFILES.md
  - npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js
  - npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js
  - bash scripts/verify-s01-runtime-truth.sh
duration: 45m
verification_result: passed
completed_at: 2026-03-11T22:42:25-03:00
blocker_discovered: false
---

# T03: Publish the authoritative support-tier package and demote legacy config surfaces

**Published `INDUSTRY_PROFILES.md` as the repo’s package source of truth, rerouted README packaging language through it, and turned the legacy client-config/PRD surfaces into clearly non-authoritative references.**

## What Happened

T03 closed the repo-level packaging ambiguity.

First, `INDUSTRY_PROFILES.md` shipped as the authoritative M001 support-tier contract. It names the active wedge (`dental`, `med_spa`, `real_estate`), the sanctioned primary stack (Meta + HubSpot + Calendly), the supported-but-secondary providers/wedges that still exist in code, and the migration-only / historical boundaries for legacy ingress and older packaging language.

Next, `README.md` was rewritten to point readers at that contract immediately, mirror the S02 payload pack, and stop presenting Twilio-flavored examples as if they were the active onboarding story. The tenant-held-secret section now distinguishes the active package from secondary or migration-era providers instead of lumping them together as equal defaults.

Then both `config/client-config.json` and `config/client-config.example.json` were rewritten as reference-only local shape samples. They now explicitly point back to `INDUSTRY_PROFILES.md`, align their actual example data to an active wedge (`med_spa`) and the primary Meta + HubSpot + Calendly stack, and remove the old coaching + GoHighLevel + Twilio posture that had been masquerading as the live package.

Finally, `PRD-setter-agent.md` got a top-level historical-context note so it stays useful background without pretending to be the live M001 sales/support contract, and `.gsd/DECISIONS.md` records that `INDUSTRY_PROFILES.md` is now the canonical package boundary while the PRD and client-config files are reference-only surfaces.

## Verification

Passed:
- `npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js`
- `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js`
- `bash scripts/verify-s01-runtime-truth.sh`

This confirms the new packaging contract is green, the active-wedge runtime regressions still pass, the inherited S02 operator-pack checks remain green, and the S01 runtime/deploy truth was not regressed.

## Diagnostics

- Read `INDUSTRY_PROFILES.md` first to inspect the active package vs supported-but-secondary vs migration-only boundary.
- Re-run `npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js` to localize future packaging drift across the top-level contract, README, or client-config surfaces.
- Re-run `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js` if a future README wording change risks breaking the S02 operator-pack contract.

## Deviations

None.

## Known Issues

- T04 still needs to align the internal onboarding/runbook/troubleshooting docs to the same packaging boundary so the whole slice ends on one consistent operator story.

## Files Created/Modified

- `INDUSTRY_PROFILES.md` — authoritative M001 support-tier/package contract
- `README.md` — repo entrypoint now routes packaging truth to `INDUSTRY_PROFILES.md` and removes the active Twilio example
- `config/client-config.json` — local reference-only sample aligned to the active package instead of legacy coaching/GHL/Twilio framing
- `config/client-config.example.json` — reference-only example aligned to the active package and linked back to the authoritative contract
- `PRD-setter-agent.md` — marked as historical context rather than live packaging truth
- `.gsd/DECISIONS.md` — recorded the package-boundary decision for future tasks
- `.gsd/milestones/M001/slices/S03/S03-PLAN.md` — marked T03 complete
