---
estimated_steps: 4
estimated_files: 3
---

# T02: Publish the Railway proof checklist and live-proof tenant patch

**Slice:** S04 — Railway production proof
**Milestone:** M001

## Description

Create the operator-facing entrypoint for real Railway proof. This task turns the S02 onboarding flow into an explicit live-proof checklist and ships the tenant patch that adds the extra proof-only tenant-held config needed for WhatsApp, HubSpot, and Calendly confirmation.

## Steps

1. Write `docs/internal-railway-proof-checklist.md` around the sanctioned `manage-tenant.js` → Railway deploy → `/health` → `/admin/runtime/diagnostics` → `scripts/test-webhook.sh` flow.
2. Add `docs/internal/payloads/tenant-railway-proof-patch.json` with tenant-safe placeholders for the extra live-proof inputs the runtime actually consumes today.
3. Document the non-negotiable proof rules: provider-side confirmation for WhatsApp, HubSpot, and Calendly; restart with fresh request IDs; rollback evidence; and blocked-state handling when live env is missing.
4. Re-run the S04 contract suite to confirm the new checklist and patch satisfy their portions of the proof pack while exposing the next missing gaps cleanly.

## Must-Haves

- [ ] The checklist reuses the existing helper, smoke script, and runtime diagnostics surfaces instead of inventing a second operator path.
- [ ] The live-proof patch stays inside the packaged wedge and tenant-held secret model, with explicit wording that deploy-wide fallbacks are compatibility paths, not the canonical proof path.

## Verification

- `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js || true`
- Inspect the remaining failures to confirm they now point at missing artifact-bundle or repo-doc wiring rather than the checklist/patch contract.

## Observability Impact

- Signals added/changed: none in the runtime; this task documents which existing signals (`/health`, `/admin/runtime/diagnostics`, smoke transcript, provider confirmation) count as proof.
- How a future agent inspects this: read the checklist, apply the patch through `manage-tenant.js`, then follow the named inspection surfaces in order.
- Failure state exposed: the checklist makes missing live prerequisites, restart caveats, and provider-verification gaps explicit instead of hidden tribal knowledge.

## Inputs

- `docs/internal/payloads/tenant-golden-path.json` and wedge-specific S02 starters — baseline tenant shape the live-proof patch must layer onto.
- `scripts/admin/manage-tenant.js` — sanctioned safe update flow for applying the patch.
- `docs/railway-runbook.md` and S04 research summary — current Railway contract plus proof-only deltas for restart, rollback, and provider confirmation.

## Expected Output

- `docs/internal-railway-proof-checklist.md` — canonical live Railway proof instructions for the packaged wedge.
- `docs/internal/payloads/tenant-railway-proof-patch.json` — tenant-safe live-proof patch layered on top of the S02 starters.
- `tests/railway-production-proof-pack.test.js` — updated expectations proving the checklist and patch are now present and shaped correctly.
