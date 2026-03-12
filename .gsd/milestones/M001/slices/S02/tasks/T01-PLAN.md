---
estimated_steps: 4
estimated_files: 2
---

# T01: Lock S02 with an operational contract suite

**Slice:** S02 — Internal onboarding and support pack
**Milestone:** M001

## Description

Create the executable proof boundary for S02 before any helper, payload, or doc work lands. This task adds a failing operational contract suite that defines the required internal operator workflow and safety rules.

## Steps

1. Add a lightweight fixture harness that can stand up a fake admin API boundary and sample tenant records for create, update, and deactivate flows.
2. Write `tests/operational-onboarding-support-pack.test.js` to assert the required CLI helper commands, redacted output shape, and at least one structured failure-path signal.
3. Extend the same suite to assert the required onboarding payload files and operator-doc safety rules, including the sanctioned smoke/diagnostics surfaces and warnings against raw tenant-detail handoffs.
4. Confirm the new suite fails against the current repo because the S02 helper and assets are still missing.

## Must-Haves

- [ ] The new test suite names the exact S02 contract for create/update/deactivate, payload starters, smoke/troubleshooting docs, and redaction behavior.
- [ ] The suite includes at least one failure-path assertion so future agents can detect broken helper env/setup without reading logs.

## Verification

- `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js || true`
- Inspect the failure output to confirm it points at missing helper/assets/docs instead of passing accidentally.

## Observability Impact

- Signals added/changed: None in runtime yet; this task freezes the expected helper and doc observability contract as executable assertions.
- How a future agent inspects this: run the new Jest file to see whether helper behavior, payload coverage, or docs drift broke the operator contract.
- Failure state exposed: failing assertions pinpoint missing CLI redaction, missing wedge payloads, or missing troubleshooting guidance.

## Inputs

- `src/routes/admin.js` — current create/get/update/delete tenant contract and the partial-`PUT` footgun the helper must compensate for.
- `scripts/test-webhook.sh` and S01 summary — sanctioned smoke path and truthful diagnostics surfaces the docs must route operators to.
- `README.md` and `config/client-config.example.json` research summary — evidence of current onboarding drift and generic/legacy examples.

## Expected Output

- `tests/operational-onboarding-support-pack.test.js` — failing operational contract coverage for the S02 operator pack.
- `tests/helpers/onboarding-support-fixtures.js` — reusable mock admin fixtures for helper-flow assertions.
