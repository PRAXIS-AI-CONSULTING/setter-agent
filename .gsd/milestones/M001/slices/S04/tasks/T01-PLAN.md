---
estimated_steps: 4
estimated_files: 2
---

# T01: Lock S04 with a Railway proof-pack contract suite

**Slice:** S04 — Railway production proof
**Milestone:** M001

## Description

Create the executable proof boundary for S04 before any new checklist, artifact, or doc work lands. This task adds a failing regression suite that defines exactly what the Railway proof pack must contain and what evidence is required before R001 can be claimed.

## Steps

1. Add a small fixture helper that enumerates the required proof-bundle files, mandatory summary keywords, and the sanctioned helper/runtime references the checklist and docs must contain.
2. Write `tests/railway-production-proof-pack.test.js` to assert the presence and content contract for the Railway proof checklist, live-proof patch, artifact bundle, and restart/rollback/provider-confirmation wording.
3. Include failure-path assertions for blocked-state capture and redaction boundaries so the suite rejects fake success summaries or unsafe artifacts.
4. Run the new Jest file and confirm it fails against the current repo because the S04 proof-pack assets and wiring are still missing.

## Must-Haves

- [ ] The new suite names the exact S04 contract for checklist guidance, live-proof patching, stable bundle files, sanctioned proof surfaces, and lifecycle evidence.
- [ ] The suite includes at least one blocked-state and one redaction assertion so missing live env or unsafe artifacts fail deterministically.

## Verification

- `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js || true`
- Inspect the failure output to confirm it points at missing S04 proof-pack assets rather than passing accidentally.

## Observability Impact

- Signals added/changed: None in runtime yet; this task freezes the required proof-pack observability contract as executable assertions.
- How a future agent inspects this: run the new Jest file to see whether the checklist, bundle, or redaction contract drifted.
- Failure state exposed: failing assertions identify whether the repo is missing sanctioned proof references, blocker wording, lifecycle evidence, or tenant-safe artifact rules.

## Inputs

- `scripts/admin/manage-tenant.js` — sanctioned tenant mutation surface the proof checklist must reuse.
- `scripts/test-webhook.sh`, `src/index.js`, and `src/services/runtime-status.js` — sanctioned ingress plus `/health` and `/admin/runtime/diagnostics` observability surfaces the proof pack must reference.
- S04 research summary — required bundle shape, provider-confirmation rule, restart/re-smoke caveat, and blocked-state semantics.

## Expected Output

- `tests/railway-production-proof-pack.test.js` — failing regression suite for the S04 Railway proof pack.
- `tests/helpers/railway-production-proof-pack-fixtures.js` — reusable expected-file and expected-keyword fixtures for the contract test.
