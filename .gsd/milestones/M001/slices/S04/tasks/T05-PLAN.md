---
estimated_steps: 5
estimated_files: 7
---

# T05: Execute the Railway proof run or record the truthful blocker bundle

**Slice:** S04 — Railway production proof
**Milestone:** M001

## Description

Perform the real S04 closure step. This task uses the sanctioned helper and checklist against the Railway deployment, captures the required bundle artifacts, and either proves the assembled tenant flow end-to-end or records the exact blocker that still prevents R001 validation.

## Steps

1. Create or update the priority tenant with `scripts/admin/manage-tenant.js`, applying the S02 starter plus the S04 live-proof patch through the safe full-object update path.
2. Deploy or restart the Railway service, capture `deploy-context.json`, then save preflight `/health` and `/admin/runtime/diagnostics` snapshots into the stable bundle.
3. Run `bash scripts/test-webhook.sh` against the Railway URL with a fresh request ID, store the transcript, and verify the sanctioned tenant-scoped form ingress still resolves correctly after deploy.
4. Confirm WhatsApp delivery, HubSpot persistence, and Calendly booking/webhook completion through provider-side evidence; then perform the restart/re-smoke check and capture post-booking diagnostics plus rollback outcome.
5. Overwrite `summary.md` and `proof-timeline.md` with the actual outcome: either successful Railway proof for the packaged wedge or an explicit blocked state naming the missing live prerequisite and next operator action.

## Must-Haves

- [ ] The proof run captures real Railway evidence and treats provider-side WhatsApp, HubSpot, and Calendly confirmation as mandatory, not optional nice-to-have notes.
- [ ] If live Railway or tenant-held provider credentials are missing, the bundle ends in an explicit blocked state instead of a vague TODO or fake success claim.

## Verification

- `bash scripts/verify-s04-railway-proof-pack.sh`
- `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js`
- `bash scripts/verify-s01-runtime-truth.sh`
- Manual artifact review: confirm `artifacts/railway-proof/latest/summary.md` matches the captured JSON/text artifacts and does not leak secrets or full phone numbers.

## Observability Impact

- Signals added/changed: live deploy context, real preflight and post-booking diagnostics, smoke transcript, restart freshness evidence, rollback result, and final proof/blocker status.
- How a future agent inspects this: read `summary.md` first, then cross-check timestamps and request IDs in the sibling bundle files and the documented runtime surfaces.
- Failure state exposed: exact live blocker, failing provider leg, stale runtime timestamps after restart, or rollback result captured in the stable bundle.

## Inputs

- T02 checklist and live-proof patch — the canonical live-proof procedure and proof-only tenant inputs.
- T03 bundle path and verifier — the stable place to store and validate the proof outcome.
- T04 wired docs — consistent instructions for deploy, smoke, diagnostics, restart, rollback, and support escalation.

## Expected Output

- `artifacts/railway-proof/latest/summary.md` — truthful success or blocked-status summary for the Railway proof run.
- `artifacts/railway-proof/latest/deploy-context.json`, `preflight-health.json`, `preflight-runtime-diagnostics.json`, `smoke-transcript.txt`, `post-booking-runtime-diagnostics.json`, `proof-timeline.md` — captured evidence for the actual run.
