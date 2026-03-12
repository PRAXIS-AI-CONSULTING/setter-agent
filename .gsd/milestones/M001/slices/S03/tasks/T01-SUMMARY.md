---
id: T01
parent: S03
milestone: M001
provides:
  - failing packaging, prompt-registry, and active-wedge scoring regressions for S03
key_files:
  - tests/priority-vertical-packaging.test.js
  - tests/prompts.test.js
  - tests/helpers/priority-vertical-packaging-fixtures.js
  - tests/qualification-engine.test.js
  - tests/scoring.test.js
key_decisions:
  - S03 reference config surfaces may satisfy the contract either by aligning to the active Meta + HubSpot + Calendly wedge or by being explicitly demoted as legacy/reference-only.
patterns_established:
  - repo-level packaging truth is enforced with contract tests that read checked-in docs/config directly and fail with surface-specific messages
  - active-wedge runtime regressions are pinned through prompt-registry plus qualification/scoring seams instead of broad end-to-end tests
observability_surfaces:
  - npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js
  - npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js
  - bash scripts/verify-s01-runtime-truth.sh
duration: 45m
verification_result: passed
completed_at: 2026-03-11
blocker_discovered: false
---

# T01: Create failing packaging contract and wedge regression tests

**Added the failing S03 contract suite and wedge-specific runtime regressions so the slice now breaks exactly on missing `med_spa` support and packaging drift.**

## What Happened

Added a new repo-level packaging contract test plus shared fixtures to freeze the S03 public/reference surfaces. The new suite checks for a missing `INDUSTRY_PROFILES.md`, missing README/prompt-doc routing to that support-tier contract, and legacy `client-config` samples that still read like the active coaching/GHL/Twilio package.

Added `tests/prompts.test.js` to pin the prompt registry contract directly. It now fails loudly when `listIndustries()` omits `med_spa`, when `prompts.med_spa` is missing, and when `getPrompt("med_spa")` silently resolves to coaching fields instead of med-spa-specific qualification behavior.

Extended the existing qualification and scoring suites with active-wedge seams for `dental`, `med_spa`, and `real_estate`. `dental` and `real_estate` remain pinned as HOT-booking paths, while `med_spa` currently fails in both suites because the runtime still falls back to coaching logic. I also removed the old prompt mock from `tests/qualification-engine.test.js` so those regressions now exercise the real prompt registry instead of a fake in-test stub.

## Verification

- Ran `npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js`
  - Failed as expected on S03 gaps only:
    - missing `INDUSTRY_PROFILES.md`
    - README and `src/prompts/README.md` not routing to the support-tier contract
    - `config/client-config.json` and `config/client-config.example.json` still presenting the coaching/GHL/Twilio sample without demotion
    - prompt registry missing `med_spa`
    - `getPrompt("med_spa")` falling back to coaching behavior
    - qualification/scoring seams treating med-spa HOT leads as `cold`
- Ran `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js`
  - Passed
- Ran `bash scripts/verify-s01-runtime-truth.sh`
  - Passed

## Diagnostics

Use `npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js` to inspect the exact remaining S03 gaps.

Failure localization is now split cleanly:
- `tests/priority-vertical-packaging.test.js` -> docs/config/support-tier drift
- `tests/prompts.test.js` -> missing prompt registration or coaching fallback
- `tests/qualification-engine.test.js` -> active-wedge runtime behavior at the qualification seam
- `tests/scoring.test.js` -> active-wedge scoring logic drift

## Deviations

None.

## Known Issues

- `med_spa` is still not registered in `src/prompts/index.js`, so the new med-spa prompt, scoring, and qualification regressions remain red.
- `INDUSTRY_PROFILES.md` does not exist yet, and the repo-level docs/config surfaces still do not route through an authoritative support-tier contract.

## Files Created/Modified

- `tests/helpers/priority-vertical-packaging-fixtures.js` — shared fixtures and assertions for S03 packaging surfaces.
- `tests/priority-vertical-packaging.test.js` — failing repo-level packaging contract for docs/config/support-tier drift.
- `tests/prompts.test.js` — failing prompt-registry contract for `med_spa` runtime support.
- `tests/qualification-engine.test.js` — real-registry qualification regressions for `dental`, `med_spa`, and `real_estate`.
- `tests/scoring.test.js` — active-wedge scoring regressions using real prompt scoring logic.
