# S03: Priority vertical packaging

**Goal:** Make `dental`, `med_spa`, and `real_estate` the explicit active Setter package across runtime prompts, docs, config references, and operator messaging while stating secondary providers, legacy ingress, and deferred wedges honestly.
**Demo:** A future operator or buyer can inspect the repo and see one consistent packaging contract: the active wedge is `dental` / `med_spa` / `real_estate`, `med_spa` is a real runtime prompt choice instead of a coaching fallback, the sanctioned primary stack is Meta + HubSpot + Calendly, and legacy or secondary surfaces are clearly labeled instead of implied as equal.

**Requirement focus:** Owns `R004` and `R006`; supports `R001` by leaving S04 with a truthful packaged wedge and sanctioned assumptions for real Railway proof.

## Must-Haves

- `dental`, `med_spa`, and `real_estate` are first-class runtime prompt choices, and the sanctioned S02 payload path can no longer onboard a `med_spa` tenant that silently falls back to coaching behavior.
- One authoritative support-tier surface states the primary wedge (`dental`, `med_spa`, `real_estate`), the primary stack (Meta + HubSpot + Calendly), the supported-but-secondary providers/wedges, and the migration-only legacy ingress boundary.
- `README.md`, internal operator docs, prompt docs, and `config/client-config*.json` stop presenting the old coaching / GoHighLevel / Twilio story as the active M001 package and instead either align to the active wedge or label themselves as historical/reference-only.

## Proof Level

- This slice proves: integration
- Real runtime required: no
- Human/UAT required: no

## Verification

- `npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js`
- `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js`
- `bash scripts/verify-s01-runtime-truth.sh`

## Observability / Diagnostics

- Runtime signals: prompt registry coverage through `listIndustries()` / `getPrompt(...)`, qualification/scoring regression coverage for the active wedge, and explicit contract-test failures when packaging surfaces drift.
- Inspection surfaces: `tests/priority-vertical-packaging.test.js`, `tests/prompts.test.js`, `tests/qualification-engine.test.js`, `tests/scoring.test.js`, `INDUSTRY_PROFILES.md`, `README.md`, `src/prompts/README.md`, and `config/client-config*.json`.
- Failure visibility: contract tests must name the missing active-wedge artifact, missing `med_spa` runtime registration, or parity-claim drift so a future agent can localize the broken packaging surface quickly.
- Redaction constraints: docs and reference configs must keep credentials as placeholders only and must not normalize tenant secrets or deploy-wide provider secrets into checked-in packaging surfaces.

## Integration Closure

- Upstream surfaces consumed: `docs/internal/payloads/tenant-dental.json`, `docs/internal/payloads/tenant-med_spa.json`, `docs/internal/payloads/tenant-real_estate.json`, `src/prompts/index.js`, `src/workflows/qualification-engine.js`, `src/scoring/engine.js`, `README.md`, `docs/internal-onboarding-checklist.md`, `docs/internal-ops-runbook.md`, `docs/internal-troubleshooting-matrix.md`, `config/client-config.json`, `config/client-config.example.json`.
- New wiring introduced in this slice: a real `med_spa` prompt pack wired into the existing prompt registry and qualification seam, plus one authoritative support-tier doc that the repo-level docs and reference config surfaces point back to.
- What remains before the milestone is truly usable end-to-end: S04 still has to prove the assembled WhatsApp + HubSpot + Calendly flow on Railway with real tenant credentials and documented deploy/smoke/diagnostic evidence.

## Tasks

- [x] **T01: Create failing packaging contract and wedge regression tests** `est:45m`
  - Why: S03 is mostly truth alignment, so the slice needs executable proof first; otherwise docs, prompts, and config samples will drift again.
  - Files: `tests/priority-vertical-packaging.test.js`, `tests/prompts.test.js`, `tests/helpers/priority-vertical-packaging-fixtures.js`, `tests/qualification-engine.test.js`, `tests/scoring.test.js`
  - Do: Add a dedicated S03 packaging contract suite patterned after the S02 support-pack test for docs/config/support-tier drift, add a focused prompt-loader regression file that fails on missing `med_spa` registration or coaching fallback, and extend qualification/scoring coverage so the active wedge behavior is pinned before implementation.
  - Verify: `npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js` (expected to fail on the missing S03 contract before later tasks fix it)
  - Done when: The new and extended tests exist, fail for the current drift, and describe the exact runtime/docs/config gaps S03 must close.
- [x] **T02: Make the active wedge first-class in runtime prompts** `est:1h`
  - Why: The biggest current lie is runtime truth — a `med_spa` tenant can be onboarded today but still falls back to coaching behavior.
  - Files: `src/prompts/med_spa.js`, `src/prompts/index.js`, `src/prompts/README.md`, `src/workflows/qualification-engine.js`, `src/scoring/engine.js`, `tests/prompts.test.js`, `tests/qualification-engine.test.js`, `tests/scoring.test.js`
  - Do: Port and adapt a real `med_spa` prompt pack, register it in the prompt loader, update prompt-facing docs, and tighten the qualification/scoring coverage inside the existing prompt + qualification + scoring seams so the three active wedges remain first-class without broadening parity.
  - Verify: `npm test -- --runInBand --runTestsByPath tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js`
  - Done when: `med_spa` is a real runtime choice, the three active wedges are pinned by tests, and no sanctioned active-wedge path silently degrades into coaching prompts.
- [x] **T03: Publish the authoritative support-tier package and demote legacy config surfaces** `est:1h`
  - Why: S03 must leave one obvious packaging contract for sales, ops, and future agents instead of spreading the truth across contradictory files.
  - Files: `INDUSTRY_PROFILES.md`, `README.md`, `config/client-config.json`, `config/client-config.example.json`, `PRD-setter-agent.md`
  - Do: Add one top-level support-tier document, route README packaging language to it, rewrite or clearly demote the legacy `client-config` samples so they no longer masquerade as the active package, and mark the old PRD as historical context instead of the live M001 contract.
  - Verify: `npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/operational-onboarding-support-pack.test.js`
  - Done when: The checked-in public/reference packaging surfaces all tell the same story about the primary wedge, primary stack, supported-but-secondary surfaces, and migration-only legacy routes.
- [x] **T04: Align internal operator docs to the same packaging boundary and close verification** `est:45m`
  - Why: S02 already shipped the onboarding/support pack; S03 has to update that pack's wording without breaking the sanctioned proof path.
  - Files: `docs/internal-onboarding-checklist.md`, `docs/internal-ops-runbook.md`, `docs/internal-troubleshooting-matrix.md`, `tests/priority-vertical-packaging.test.js`
  - Do: Update the internal operator docs to point at the new support-tier contract, reinforce that Meta + HubSpot + Calendly is the active path, label secondary providers/wedges honestly, and keep the sanctioned smoke/health/diagnostics path intact so S01/S02 proof still holds.
  - Verify: `npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js tests/operational-onboarding-support-pack.test.js && bash scripts/verify-s01-runtime-truth.sh`
  - Done when: Internal onboarding/support docs match the new package contract, inherited S01/S02 verification still passes, and the full S03 verification set is green.

## Files Likely Touched

- `tests/priority-vertical-packaging.test.js`
- `tests/prompts.test.js`
- `tests/helpers/priority-vertical-packaging-fixtures.js`
- `tests/qualification-engine.test.js`
- `tests/scoring.test.js`
- `src/prompts/med_spa.js`
- `src/prompts/index.js`
- `src/prompts/README.md`
- `src/workflows/qualification-engine.js`
- `src/scoring/engine.js`
- `INDUSTRY_PROFILES.md`
- `README.md`
- `config/client-config.json`
- `config/client-config.example.json`
- `PRD-setter-agent.md`
- `docs/internal-onboarding-checklist.md`
- `docs/internal-ops-runbook.md`
- `docs/internal-troubleshooting-matrix.md`
