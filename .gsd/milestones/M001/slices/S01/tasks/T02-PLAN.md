---
estimated_steps: 4
estimated_files: 4
---

# T02: Make health and runtime diagnostics truthful

**Slice:** S01 — Runtime truth and deploy surfaces
**Milestone:** M001

## Description

Implement the runtime inspection seam that S01 needs: truthful health checks, structured worker/runtime status, and an admin-safe diagnostics route that surfaces actionable failure state without exposing secrets.

## Steps

1. Create a small runtime-status module to hold dependency-check results, worker bootstrap/reconcile snapshots, legacy-route mode, and last-error metadata for the single-process runtime.
2. Update `src/index.js` so `/health` checks Redis and Supabase truthfully, records structured status in the runtime-status module, and publishes redacted dependency state instead of false greens.
3. Extend `src/routes/admin.js` with an admin-key-protected runtime diagnostics endpoint that exposes the worker/bootstrap snapshot and other operator-safe inspection fields.
4. Iterate until `tests/runtime-health-diagnostics.test.js` passes and the failure-path assertion proves operators can localize degraded dependency state quickly.

## Must-Haves

- [ ] Supabase health only reports healthy when the query result itself is healthy, not merely when the promise resolves.
- [ ] Diagnostics expose dependency status, worker/bootstrap state, and failure metadata in structured redacted JSON behind admin auth.

## Verification

- `npm test -- --runInBand --runTestsByPath tests/runtime-health-diagnostics.test.js`
- Targeted manual check during execution: `curl -s http://127.0.0.1:3000/health` and `curl -s -H 'x-admin-key:***' http://127.0.0.1:3000/admin/runtime/diagnostics` once the app is running locally.

## Observability Impact

- Signals added/changed: structured dependency status, worker bootstrap/reconcile timestamps, legacy-route mode, and last-error metadata.
- How a future agent inspects this: `GET /health` for public readiness truth and the admin diagnostics endpoint for deeper runtime state.
- Failure state exposed: degraded dependency reason, worker bootstrap/reconcile failure snapshot, and whether legacy compatibility mode is active.

## Inputs

- `tests/runtime-health-diagnostics.test.js` — failing assertions that define the required inspection surface.
- `src/index.js` / `src/routes/admin.js` — current runtime and admin seams where the new observability contract must live.
- `src/lib/supabase.js` — existing Supabase dependency boundary that must be checked truthfully.

## Expected Output

- `src/services/runtime-status.js` — shared redacted runtime status seam.
- `src/index.js` — truthful `/health` implementation wired to runtime status.
- `src/routes/admin.js` — admin diagnostics route exposing operator-safe runtime state.
- `tests/runtime-health-diagnostics.test.js` — passing proof for health/readiness and diagnostic failure visibility.
