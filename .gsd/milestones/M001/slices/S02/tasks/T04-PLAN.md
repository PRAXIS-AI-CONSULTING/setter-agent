---
estimated_steps: 5
estimated_files: 5
---

# T04: Publish the onboarding checklist and support runbooks

**Slice:** S02 — Internal onboarding and support pack
**Milestone:** M001

## Description

Turn the helper and payloads into a coherent internal operator path. This task publishes the checked-in checklist, runbook, and troubleshooting matrix that show exactly how to onboard, smoke-test, inspect, update, deactivate, and support a tenant from the S01 baseline.

## Steps

1. Write `docs/internal-onboarding-checklist.md` as the shortest-path create -> smoke -> inspect -> handoff checklist using the new helper and sanctioned smoke command.
2. Write `docs/internal-ops-runbook.md` for the full create/update/deactivate procedure, including the fetch-merge-full-`PUT` rule, expected helper inputs, and rollback/deactivation notes.
3. Write `docs/internal-troubleshooting-matrix.md` that routes common failures to `GET /health`, `GET /admin/runtime/diagnostics`, and `bash scripts/test-webhook.sh`, while calling out unsupported or archive-only proof surfaces.
4. Update `README.md` to link the operator pack and mention the new helper without regressing the S01 Railway/runtime truth.
5. Make the operational contract suite and the S01 verifier pass together.

## Must-Haves

- [ ] A future operator can follow one checked-in path to create, update, deactivate, smoke-test, and troubleshoot a tenant without code edits or tribal knowledge.
- [ ] The docs explicitly warn against raw `GET /admin/tenants/:id` support handoffs, partial nested updates, and overstating secondary provider or wedge parity.

## Verification

- `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js`
- `bash scripts/verify-s01-runtime-truth.sh`

## Observability Impact

- Signals added/changed: no new runtime signals; this task makes the existing health, diagnostics, and smoke surfaces the explicit operator inspection path.
- How a future agent inspects this: follow the checklist/runbook/matrix or grep them for `/health`, `/admin/runtime/diagnostics`, and `scripts/test-webhook.sh` references.
- Failure state exposed: troubleshooting docs tell future agents where each class of failure shows up and which surfaces are unsafe or insufficient.

## Inputs

- `scripts/admin/manage-tenant.js` — the sanctioned operator helper this docs pack must teach.
- `docs/internal/payloads/*.json` — the starter payloads the checklist and runbook must point to.
- `README.md` / S01 summary — existing runtime truth language that must stay intact while adding S02 links.

## Expected Output

- `docs/internal-onboarding-checklist.md` — short operator checklist.
- `docs/internal-ops-runbook.md` — canonical internal lifecycle procedure.
- `docs/internal-troubleshooting-matrix.md` — tenant-safe support routing guide.
- `README.md` — linked operator pack with no S01 truth regressions.
- `tests/operational-onboarding-support-pack.test.js` — passing doc-coverage assertions.
