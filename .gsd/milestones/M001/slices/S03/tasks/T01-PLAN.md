---
estimated_steps: 4
estimated_files: 5
---

# T01: Create failing packaging contract and wedge regression tests

**Slice:** S03 — Priority vertical packaging
**Milestone:** M001

## Description

Create the executable proof for S03 before changing runtime or docs. This task adds a dedicated packaging contract suite and extends existing runtime tests so the slice fails loudly on the exact drift S03 is supposed to remove: missing `med_spa` runtime registration, active-wedge packaging drift, and docs/config language that still implies the old coaching/GHL/Twilio story is the active M001 package.

## Steps

1. Add `tests/priority-vertical-packaging.test.js` and a small helper fixture file that read the key public/reference packaging surfaces (`README.md`, `src/prompts/README.md`, `config/client-config*.json`, and any new top-level support-tier doc path) and assert the active wedge plus support-tier boundary explicitly.
2. Add `tests/prompts.test.js` with failing assertions that require the prompt registry to expose `dental`, `med_spa`, and `real_estate` as first-class industries and that catch a `med_spa` lookup silently resolving to coaching behavior.
3. Extend `tests/qualification-engine.test.js` and `tests/scoring.test.js` with active-wedge regression cases that pin the intended `dental` / `med_spa` / `real_estate` qualification and scoring seams without widening parity to deferred wedges.
4. Run the new verification target, confirm it fails only on missing S03 behavior, and tighten assertion messages so the next tasks know exactly which surface broke.

## Must-Haves

- [ ] The new contract suite fails on missing active-wedge packaging surfaces, missing `med_spa` runtime support, or docs that imply parity for secondary providers/wedges.
- [ ] Extended qualification/scoring tests create a failing guardrail around the active wedge before implementation starts.

## Verification

- `npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js`
- The run fails because S03 is not implemented yet, and the failures point to the missing `med_spa` prompt/runtime registration and packaging-language drift rather than unrelated errors.

## Observability Impact

- Signals added/changed: explicit contract-test failures for missing active-wedge docs/config/runtime artifacts.
- How a future agent inspects this: run `npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js`.
- Failure state exposed: whether breakage is in prompt registration, qualification/scoring behavior, or support-tier packaging language.

## Inputs

- `tests/operational-onboarding-support-pack.test.js` — proven pattern for packaging truth as executable repo-level contract checks.
- `src/prompts/index.js` and `src/workflows/qualification-engine.js` — current runtime seam where `med_spa` falls back to coaching if not registered.
- `README.md`, `src/prompts/README.md`, `config/client-config.json`, `config/client-config.example.json` — current packaging surfaces most likely to drift.
- `.gsd/milestones/M001/slices/S03/S03-RESEARCH.md` — identifies the exact S03 truth gaps to freeze first.

## Expected Output

- `tests/priority-vertical-packaging.test.js` — failing executable contract for S03 packaging truth.
- `tests/prompts.test.js` — failing prompt-loader regression coverage for the active wedge.
- `tests/helpers/priority-vertical-packaging-fixtures.js` — shared assertions/fixtures for the new contract suite.
- `tests/qualification-engine.test.js` — extended wedge-specific regression coverage.
- `tests/scoring.test.js` — extended wedge-specific scoring coverage.
