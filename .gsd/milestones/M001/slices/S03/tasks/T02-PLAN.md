---
estimated_steps: 4
estimated_files: 8
---

# T02: Make the active wedge first-class in runtime prompts

**Slice:** S03 — Priority vertical packaging
**Milestone:** M001

## Description

Close the core runtime truth gap by making `med_spa` a real prompt pack and keeping the three active wedges pinned inside the existing prompt, qualification, and scoring seams. This task is not a broad runtime rewrite; it is a surgical fix so the sanctioned S02 payloads line up with the runtime behavior they imply.

## Steps

1. Create `src/prompts/med_spa.js` by adapting the proven speed-to-lead prompt baseline to Setter's current prompt shape, language, and booking/token conventions.
2. Register `med_spa` in `src/prompts/index.js`, keep `listIndustries()` aligned, and update `src/prompts/README.md` so the prompt docs reflect the actual active wedge rather than the old prompt catalogue.
3. Adjust the qualification/scoring seam only where needed to keep `dental`, `med_spa`, and `real_estate` behaving credibly as active wedges, using the existing `src/workflows/qualification-engine.js` and `src/scoring/engine.js` boundary instead of branching runtime behavior elsewhere.
4. Re-run the S03 wedge-runtime tests and make the active-wedge regressions pass without widening parity claims for secondary providers or deferred industries.

## Must-Haves

- [ ] `med_spa` is a first-class registered prompt pack, and the active wedge no longer relies on coaching fallback behavior.
- [ ] The three active wedges are covered by qualification/scoring tests that guard against future drift inside the existing seams.

## Verification

- `npm test -- --runInBand --runTestsByPath tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js`
- The prompt registry and runtime assertions pass with `dental`, `med_spa`, and `real_estate` all recognized as active-wedge choices.

## Observability Impact

- Signals added/changed: prompt-registry and qualification/scoring regressions for the active wedge.
- How a future agent inspects this: re-run `npm test -- --runInBand --runTestsByPath tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js` and inspect `src/prompts/index.js` plus `src/prompts/README.md` for the canonical runtime list.
- Failure state exposed: missing or broken active-wedge prompt registration, or wedge-specific scoring behavior drifting out of the sanctioned package.

## Inputs

- `src/prompts/dental.js` and `src/prompts/real_estate.js` — existing active-wedge prompt shape and conventions to stay consistent with.
- `/home/alonso/projects/speed-to-lead-agent/src/prompts/med_spa.js` — proven baseline for the missing prompt pack.
- `tests/prompts.test.js`, `tests/qualification-engine.test.js`, and `tests/scoring.test.js` — failing active-wedge runtime regressions produced by T01.
- `.gsd/DECISIONS.md` D001 / D005 / D006 — locked scope to the three-vertical wedge without broadening parity.

## Expected Output

- `src/prompts/med_spa.js` — real med spa prompt pack aligned to Setter's current runtime shape.
- `src/prompts/index.js` — active-wedge registry includes `med_spa`.
- `src/prompts/README.md` — prompt docs reflect the actual active wedge.
- `src/workflows/qualification-engine.js` — runtime seam aligned with the active wedge tests.
- `src/scoring/engine.js` — scoring seam adjusted only where needed for the active wedge.
- `tests/prompts.test.js` — passing prompt-loader regression coverage for the active wedge.
- `tests/qualification-engine.test.js` — passing wedge-runtime regression coverage.
- `tests/scoring.test.js` — passing wedge-scoring regression coverage.
