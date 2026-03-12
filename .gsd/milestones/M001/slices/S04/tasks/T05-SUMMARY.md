---
id: T05
parent: S04
milestone: M001
provides:
  - Truthful Railway proof blocker bundle populated with live read-only evidence from the linked production service, including the exact missing prerequisite that prevents the sanctioned proof flow from starting
key_files:
  - artifacts/railway-proof/latest/summary.md
  - artifacts/railway-proof/latest/deploy-context.json
  - artifacts/railway-proof/latest/preflight-health.json
  - artifacts/railway-proof/latest/preflight-runtime-diagnostics.json
  - artifacts/railway-proof/latest/post-booking-runtime-diagnostics.json
  - artifacts/railway-proof/latest/smoke-transcript.txt
  - artifacts/railway-proof/latest/proof-timeline.md
key_decisions:
  - none
patterns_established:
  - When live proof cannot start, replace placeholders with read-only Railway evidence and name the exact missing prerequisite instead of fabricating tenant setup, smoke, provider, or restart claims
observability_surfaces:
  - railway status --json
  - https://speed-to-lead-production-354d.up.railway.app/health
  - https://speed-to-lead-production-354d.up.railway.app/admin/runtime/diagnostics
  - artifacts/railway-proof/latest/
  - bash scripts/verify-s04-railway-proof-pack.sh
  - npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js
  - bash scripts/verify-s01-runtime-truth.sh
duration: 55m
verification_result: passed
completed_at: 2026-03-12
blocker_discovered: false
---

# T05: Execute the Railway proof run or record the truthful blocker bundle

**Replaced the S04 placeholder bundle with live Railway read-only evidence and a truthful blocked state: the linked production service is healthy on `/health` but the sanctioned proof path is dead because `/admin/runtime/diagnostics` returns `ADMIN_API_KEY not configured`.**

## What Happened

I followed the T05 contract far enough to determine whether a real Railway proof run could start truthfully, without inventing a fake tenant flow.

What I verified from the real linked Railway target:
- Linked the current repo to Railway project `perceptive-hope`, environment `production`, service `speed-to-lead`.
- Captured the active deployment reference `a374a8b7-fd73-4351-9841-ee740a427e05`, created `2026-02-23T02:43:17.051Z`, from `railway status --json`.
- Captured real public health from `https://speed-to-lead-production-354d.up.railway.app/health`, which returned HTTP `200` with `{"status":"ok"}`.
- Captured the decisive blocker from `https://speed-to-lead-production-354d.up.railway.app/admin/runtime/diagnostics`, which returned HTTP `500` with `{"error":"ADMIN_API_KEY not configured"}`.

That blocker stops the sanctioned S04 path at the gate:
- `scripts/admin/manage-tenant.js` depends on the admin API contract, so I could not truthfully create or update the priority tenant through the required helper path.
- Without helper-driven tenant setup, there is no sanctioned tenant slug + form secret pair for `bash scripts/test-webhook.sh`.
- Without working admin diagnostics, there is no acceptable preflight/post-booking runtime evidence surface.
- Without a real tenant flow, provider-side WhatsApp, HubSpot, and Calendly confirmation would be fake.

So I did the correct thing for T05: I overwrote the stable bundle with a **truthful blocked handoff**, not a fake green proof. The bundle now records the real linked deployment metadata, actual `/health` evidence, the real `/admin/runtime/diagnostics` failure, the fact that no smoke/provider/restart steps were executed, and the next exact operator action: configure `ADMIN_API_KEY` on the Railway production service, then rerun the sanctioned proof flow.

I did **not** trigger a Railway restart/redeploy or mutate tenant state after finding the blocker. With the admin prerequisite missing, those actions would have been noisy and non-credible.

## Verification

Passed:
- `bash scripts/verify-s04-railway-proof-pack.sh`
- `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js`
- `bash scripts/verify-s01-runtime-truth.sh`

Behavior confirmed:
- `railway status --json` reported the linked live deployment and public domain used in the bundle.
- `GET /health` returned HTTP `200`.
- `GET /admin/runtime/diagnostics` returned HTTP `500` with `ADMIN_API_KEY not configured`, which matches the blocker recorded in `artifacts/railway-proof/latest/summary.md`, `preflight-runtime-diagnostics.json`, and `proof-timeline.md`.
- The updated bundle stayed redacted and passed both the fast verifier and the Jest contract suite.

## Diagnostics

Inspect the current live blocker in this order:
1. `artifacts/railway-proof/latest/summary.md` — top-level blocked state and next truthful step.
2. `artifacts/railway-proof/latest/deploy-context.json` — exact Railway project/environment/service/deployment reference used for the blocker capture.
3. `artifacts/railway-proof/latest/preflight-health.json` — real `/health` snapshot proving the public service was up.
4. `artifacts/railway-proof/latest/preflight-runtime-diagnostics.json` — exact `/admin/runtime/diagnostics` failure (`ADMIN_API_KEY not configured`).
5. `artifacts/railway-proof/latest/proof-timeline.md` — what was observed vs. what was intentionally not executed.
6. Re-run `bash scripts/verify-s04-railway-proof-pack.sh` and `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js` after any live fix.

## Deviations

None. The task plan explicitly allowed a truthful blocker bundle when the live proof prerequisites were missing, and that is what the linked Railway target required.

## Known Issues

- S04 still does not have a real end-to-end Railway proof because the linked production service does not have `ADMIN_API_KEY` configured, which blocks the sanctioned admin helper and diagnostics surfaces.
- Provider-side WhatsApp, HubSpot, and Calendly confirmation remain unverified because the proof could not reach a real tenant smoke/booking run.

## Files Created/Modified

- `artifacts/railway-proof/latest/summary.md` — replaced the placeholder text with the real blocked-state narrative and next truthful operator step.
- `artifacts/railway-proof/latest/deploy-context.json` — recorded the actual linked Railway project, environment, service, deployment, repo, and blocker reason.
- `artifacts/railway-proof/latest/preflight-health.json` — recorded the live `/health` result from the Railway public domain.
- `artifacts/railway-proof/latest/preflight-runtime-diagnostics.json` — recorded the live `/admin/runtime/diagnostics` failure that blocks the proof path.
- `artifacts/railway-proof/latest/post-booking-runtime-diagnostics.json` — converted the placeholder into a truthful blocked-state artifact tied to the same missing admin prerequisite.
- `artifacts/railway-proof/latest/smoke-transcript.txt` — recorded that `scripts/test-webhook.sh` was intentionally not executed because no sanctioned tenant could be prepared.
- `artifacts/railway-proof/latest/proof-timeline.md` — replaced placeholder checklist items with timestamped read-only evidence and explicit skipped steps.
