---
id: T02
parent: S01
milestone: M001
provides:
  - Truthful public health output plus an admin-safe runtime diagnostics surface backed by shared runtime state
key_files:
  - src/services/runtime-status.js
  - src/index.js
  - src/routes/admin.js
  - tests/runtime-health-diagnostics.test.js
  - .gsd/DECISIONS.md
key_decisions:
  - Persist runtime inspection state in a singleton service so both `/health` and admin diagnostics report the same dependency, worker, and failure truth.
patterns_established:
  - Public health returns redacted dependency and worker summary while admin diagnostics exposes deeper operator-safe state from the same runtime snapshot.
observability_surfaces:
  - GET /health
  - GET /admin/runtime/diagnostics
  - tests/runtime-health-diagnostics.test.js
  - structured runtime-status dependency and worker snapshots
duration: 1h15m
verification_result: passed
completed_at: 2026-03-11
blocker_discovered: false
---

# T02: Make health and runtime diagnostics truthful

**Added a shared runtime-status seam, made `/health` truthful, and shipped an admin-protected diagnostics endpoint with redacted failure metadata.**

## What Happened

Implemented `src/services/runtime-status.js` as the shared inspection seam for the single-process runtime. It now persists the latest Redis and Supabase dependency checks, worker bootstrap/reconcile snapshots, legacy-route mode, and last-error metadata.

Updated `src/index.js` so `/health` no longer reports false greens. Redis health now records `up/down` plus failure reason when ping fails. Supabase health now treats a query result with an `error` payload as degraded instead of marking it healthy just because the promise resolved. The health response now returns structured JSON with `status`, `dependencies`, `workers`, and `ingress.legacy_routes.mode`.

Wired worker bootstrap and reconcile execution into the runtime-status seam so operators can see whether the worker loop last ran, succeeded, or failed, including timestamps and the last failure snapshot. Legacy ingress mode is also tracked explicitly as `disabled` or `migration-only`.

Extended `src/routes/admin.js` with admin-key-protected runtime diagnostics routes at both `/admin/runtime` and `/admin/runtime/diagnostics`. The diagnostics response exposes operator-safe runtime state without echoing secrets.

Expanded `tests/runtime-health-diagnostics.test.js` to assert the canonical diagnostics route and to prove that a degraded dependency failure remains inspectable from the admin diagnostics surface after the triggering health check.

Appended D009 to `.gsd/DECISIONS.md` to record the shared runtime inspection seam decision.

## Verification

Passed targeted task verification:

- `npm test -- --runInBand --runTestsByPath tests/runtime-health-diagnostics.test.js`
  - verified truthful Supabase degradation on query error payloads
  - verified admin-key-protected diagnostics response shape
  - verified Redis degradation reasons surface in `/health`
  - verified degraded dependency metadata persists into admin diagnostics

Passed direct observability checks against a real local process started on a free port:

- `curl -s http://127.0.0.1:35597/health | jq '{status, dependencies, ingress, workers}'`
- `curl -s -H 'x-admin-key:local-runtime-check' http://127.0.0.1:35597/admin/runtime/diagnostics | jq '{status, dependencies, workers, ingress, last_error}'`

Ran slice-level verification and recorded current status:

- `npm test -- --runInBand --runTestsByPath tests/runtime-health-diagnostics.test.js tests/runtime-ingress-contract.test.js`
  - partial pass: runtime health/diagnostics tests passed
  - expected remaining failure: legacy-route migration headers are still missing and belong to T03
- `bash scripts/verify-s01-runtime-truth.sh`
  - expected red drift remains for T03/T04 repo/doc/env/deploy surfaces

## Diagnostics

Future agents can inspect this work through:

- `GET /health` — redacted public runtime truth for dependency state, summarized worker state, and legacy-route mode
- `GET /admin/runtime/diagnostics` — admin-key-protected deep runtime inspection with dependency reasons, worker bootstrap/reconcile snapshots, legacy-route configuration, and `last_error`
- `src/services/runtime-status.js` — shared singleton that persists the latest runtime truth across requests
- `npm test -- --runInBand --runTestsByPath tests/runtime-health-diagnostics.test.js` — CI-safe executable proof for the runtime health/diagnostics contract

## Deviations

- Added `/admin/runtime` as an alias to `/admin/runtime/diagnostics` so existing callers can use the shorter path while the task’s required canonical diagnostics route remains available.

## Known Issues

- `tests/runtime-ingress-contract.test.js` still has the expected T03 failure: legacy unscoped aliases do not yet emit `x-legacy-route-mode` and `x-tenant-slug` headers.
- `bash scripts/verify-s01-runtime-truth.sh` is still red on the expected T03/T04 drift around smoke tooling, docs, env template, and deploy/package surfaces.

## Files Created/Modified

- `src/services/runtime-status.js` — new singleton runtime inspection seam for dependency status, worker snapshots, legacy-route mode, and last-error metadata.
- `src/index.js` — truthful `/health` implementation plus runtime-status wiring for worker bootstrap/reconcile and legacy-route state.
- `src/routes/admin.js` — admin-protected runtime diagnostics endpoints exposing operator-safe structured JSON.
- `tests/runtime-health-diagnostics.test.js` — updated contract coverage for the canonical diagnostics route and persisted degraded failure visibility.
- `.gsd/DECISIONS.md` — appended D009 documenting the shared runtime inspection seam decision.
