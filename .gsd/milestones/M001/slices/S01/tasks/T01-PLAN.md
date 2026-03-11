---
estimated_steps: 4
estimated_files: 5
---

# T01: Lock the slice with red contract tests and a verifier

**Slice:** S01 — Runtime truth and deploy surfaces
**Milestone:** M001

## Description

Create the executable proof boundary for S01 before implementation changes land. This task adds failing tests and a verifier that define the required health, diagnostics, tenant-scoped ingress, and Railway/deploy truth contract.

## Steps

1. Add any missing HTTP test helper dependency needed to exercise the Express runtime from Jest without starting an external server.
2. Write `tests/runtime-health-diagnostics.test.js` to assert truthful dependency reporting, a redacted admin diagnostics surface, and at least one degraded/failure-path signal.
3. Write `tests/runtime-ingress-contract.test.js` to assert the sanctioned tenant-scoped form ingress and the intended legacy-route behavior boundary.
4. Add `scripts/verify-s01-runtime-truth.sh` to fail on drift across Railway config, env template, docs references, smoke helper, and broken deploy/package surfaces.

## Must-Haves

- [ ] The new tests name the exact runtime and observability contract S01 must satisfy and fail against the current repo state.
- [ ] The verifier is executable, CI-friendly, and checks the checked-in deploy/env/docs/smoke surfaces rather than relying on human inspection.

## Verification

- `npm test -- --runInBand --runTestsByPath tests/runtime-health-diagnostics.test.js tests/runtime-ingress-contract.test.js || true`
- `bash scripts/verify-s01-runtime-truth.sh || true`

## Observability Impact

- Signals added/changed: None yet in runtime; this task defines the required health/diagnostic signals as executable expectations.
- How a future agent inspects this: run the new Jest files and verifier to see exactly which contract edge is still drifting.
- Failure state exposed: failing assertions pinpoint missing health fields, bad legacy-route behavior, or doc/env/package drift.

## Inputs

- `package.json` — existing Jest scripts and the current broken deploy/test script surfaces.
- `src/index.js` / `src/routes/admin.js` research summary — defines the real runtime seam the tests must lock.
- `README.md`, `config/.env.example`, `railway.json`, `docker-compose.prod.yml`, `scripts/test-webhook.sh` research summary — defines the deploy/docs/smoke surfaces the verifier must police.

## Expected Output

- `tests/runtime-health-diagnostics.test.js` — failing runtime/diagnostics contract coverage for S01.
- `tests/runtime-ingress-contract.test.js` — failing tenant-scoped ingress and legacy-boundary coverage for S01.
- `scripts/verify-s01-runtime-truth.sh` — failing executable verifier for docs/env/deploy/smoke truth.
- `package.json` / `package-lock.json` — any minimal test-helper dependency and script wiring needed to run the new checks.
