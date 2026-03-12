---
id: T02
parent: S03
milestone: M001
provides:
  - real med_spa runtime prompt registration plus passing active-wedge prompt, qualification, and scoring regressions
key_files:
  - src/prompts/med_spa.js
  - src/prompts/index.js
  - src/prompts/README.md
  - .gsd/DECISIONS.md
key_decisions:
  - D020: keep active-wedge qualification/scoring specialization inside registered prompt packs instead of branching the engines
patterns_established:
  - active-wedge runtime truth is fixed by registering real prompt packs through the existing prompt -> qualification -> scoring seam
  - prompt docs now point at the future top-level support-tier contract so runtime packaging cannot drift independently
observability_surfaces:
  - npm test -- --runInBand --runTestsByPath tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js
  - npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js
  - npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js
  - bash scripts/verify-s01-runtime-truth.sh
duration: 35m
verification_result: passed
completed_at: 2026-03-11
blocker_discovered: false
---

# T02: Make the active wedge first-class in runtime prompts

**Added a real `med_spa` prompt pack, registered it in the runtime loader, and made the active-wedge prompt/qualification/scoring regressions pass without changing the engine seams.**

## What Happened

Created `src/prompts/med_spa.js` by porting the proven med-spa baseline into Setter's current prompt shape, token usage, booking copy, and Spanish-language conventions. The new pack now exports med-spa-specific qualification questions, scoring logic, and response templates instead of relying on the coaching fallback.

Registered `med_spa` in `src/prompts/index.js`, which made `listIndustries()`, `prompts.med_spa`, and `getPrompt("med_spa")` all resolve through the normal runtime registry. That was enough to restore the active-wedge runtime truth inside the existing qualification and scoring seams, so `src/workflows/qualification-engine.js` and `src/scoring/engine.js` did not need branching changes.

Rewrote `src/prompts/README.md` to reflect the live M001 runtime reality: the active wedge is `dental`, `med_spa`, and `real_estate`; non-primary packs are called out honestly; and prompt readers are pointed at `INDUSTRY_PROFILES.md` as the packaging-contract destination that T03 still needs to publish.

Appended D020 to `.gsd/DECISIONS.md` to lock in the pattern that active-wedge specialization stays in registered prompt packs instead of leaking into bespoke engine logic.

## Verification

- Ran `npm test -- --runInBand --runTestsByPath tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js`
  - Passed. `med_spa` is now a first-class prompt choice and the active-wedge runtime regressions are green.
- Ran `npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js`
  - Partially passed as expected for an intermediate S03 task: prompt, qualification, and scoring suites passed; packaging contract still fails on the remaining T03 gaps (`INDUSTRY_PROFILES.md`, README routing, and legacy config demotion/alignment).
- Ran `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js`
  - Passed.
- Ran `bash scripts/verify-s01-runtime-truth.sh`
  - Passed.

## Diagnostics

To inspect this task later:

- Re-run `npm test -- --runInBand --runTestsByPath tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js` for the active-wedge runtime contract.
- Inspect `src/prompts/index.js` to confirm `med_spa` is registered in the canonical prompt loader.
- Inspect `src/prompts/med_spa.js` for the med-spa-specific qualification fields and scoring rules.
- Inspect `src/prompts/README.md` for the canonical runtime prompt list and packaging-contract pointer.

## Deviations

None.

## Known Issues

- `tests/priority-vertical-packaging.test.js` still fails because T03 has not yet published `INDUSTRY_PROFILES.md`, routed `README.md` through it, or demoted/aligned the legacy `config/client-config*.json` surfaces.

## Files Created/Modified

- `src/prompts/med_spa.js` — new first-class med-spa prompt pack aligned to Setter runtime conventions.
- `src/prompts/index.js` — registered `med_spa` in the canonical prompt loader and industry list.
- `src/prompts/README.md` — updated prompt docs to reflect the active wedge and point at the packaging contract.
- `.gsd/DECISIONS.md` — appended D020 to preserve the prompt-pack-first runtime specialization pattern.
- `.gsd/milestones/M001/slices/S03/S03-PLAN.md` — marked T02 complete.
