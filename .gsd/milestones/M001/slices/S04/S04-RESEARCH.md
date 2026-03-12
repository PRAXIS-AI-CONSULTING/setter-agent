# M001/S04 — Research

**Date:** 2026-03-12

## Active Requirement Focus

- **Primary owner:** `R001` — prove the real golden-path tenant flow end-to-end on the assembled Railway deployment.
- **Supporting validated requirements:** `R002`, `R003`, and `R005` — S04 must reuse the shipped admin helper, Railway contract, health/diagnostics surfaces, and sanctioned smoke path rather than inventing a second ops flow.
- **Supporting validated requirements:** `R004` and `R006` — the live proof must stay inside the packaged wedge (`dental`, `med_spa`, `real_estate`) and the sanctioned stack (Meta + HubSpot + Calendly), with no parity claims for secondary providers.

## Summary

S04 is the last real milestone risk. The repo already has the contract pieces: Railway-first docs, a safe tenant helper, a sanctioned tenant-scoped form smoke path, and truthful runtime health/diagnostics. What it does **not** have is a stable Railway production-proof bundle or a checked-in live-proof checklist that turns those pieces into one repeatable, tenant-safe proof run. Right now the project can prove deploy truth locally and it can prove operator repeatability locally, but it still cannot prove the assembled system on Railway without tribal knowledge.

The most important research finding is that the current sanctioned smoke path is narrower than the actual requirement. `bash scripts/test-webhook.sh` proves only `POST /webhook/:tenantSlug/form` plus tenant routing headers. It does **not** prove WhatsApp delivery, HubSpot persistence, Calendly booking confirmation, or Railway restart behavior. Worse, several downstream provider side effects are effectively best-effort today: `sendText()` returns `{ success: false }` instead of throwing, `syncToCRM()` catches and logs provider failures without failing the webhook, and booking-side CRM sync errors are also swallowed. That means an HTTP 200 from the sanctioned smoke route is not enough to claim production proof.

The right S04 shape is therefore **artifact-driven production proof**, not a rewrite. Reuse S01's repo/runtime truth, S02's helper-driven onboarding flow, and the speed-to-lead repo's blocker-safe live-proof artifact pattern. But adapt it to Setter's actual sanctioned flow: helper-based tenant creation/update, Railway deploy, `/health` + `/admin/runtime/diagnostics` capture, tenant-scoped form smoke, provider-side confirmation for WhatsApp + HubSpot + Calendly, and an explicit restart/rollback evidence step. If live credentials or Railway env are unavailable, the slice should still leave a truthful blocked bundle instead of vague TODO prose.

## Recommendation

Treat S04 as five bounded moves:

1. **Start with a failing S04 proof-pack contract**
   - Add one focused regression suite that freezes the required S04 surfaces:
     - a checked-in Railway production-proof checklist/runbook extension
     - a stable artifact directory for the latest proof bundle
     - clear references back to `scripts/admin/manage-tenant.js`, `bash scripts/test-webhook.sh`, `/health`, and `/admin/runtime/diagnostics`
     - explicit wording that the proof remains blocked when live Railway/provider evidence is missing
   - Do not rely on ad hoc notes in task summaries; make the proof pack executable and drift-resistant.

2. **Create a stable Railway proof bundle path and checklist**
   - Mirror the speed-to-lead `artifacts/live-proof/latest/*` pattern, but adapt it to Setter's form-led sanctioned flow.
   - Recommended stable path: `artifacts/railway-proof/latest/`
   - Recommended required files:
     - `summary.md`
     - `deploy-context.json`
     - `preflight-health.json`
     - `preflight-runtime-diagnostics.json`
     - `smoke-transcript.txt`
     - `post-booking-runtime-diagnostics.json`
     - `proof-timeline.md`
   - `summary.md` should explicitly mention: Railway deploy, tenant slug, form smoke, WhatsApp, HubSpot, Calendly, booking confirmed, restart check, rollback result, and the single-service caveat.

3. **Prove the sanctioned assembled flow, not just ingress**
   - The live proof sequence should be:
     1. create or update the tenant with `scripts/admin/manage-tenant.js`
     2. deploy to Railway
     3. capture `/health` and `/admin/runtime/diagnostics`
     4. run `bash scripts/test-webhook.sh --url https://<railway-app> --tenant <slug> --secret <tenant-form-webhook-secret>`
     5. confirm the WhatsApp message actually arrived on the lead side
     6. confirm HubSpot actually persisted the lead/contact/deal on the provider side
     7. complete the Calendly booking and confirm the webhook lands back in Setter
     8. capture post-booking diagnostics and any safe local archive corroboration (`appointments`, `leads`) without treating archive-only data as primary proof
   - Because provider failures are swallowed in several paths, do **not** equate successful webhook HTTP responses with downstream success.

4. **Make lifecycle proof explicit**
   - S01 already proved worker bootstrap failures degrade status truthfully; S04 must now prove that same-process workers come back correctly after a real Railway deploy/restart.
   - Include one explicit lifecycle step in the checklist:
     - Railway deploy or restart
     - wait for `/health` 200
     - verify `/admin/runtime/diagnostics` shows fresh bootstrap/reconcile timestamps and no stale `last_error`
     - rerun the sanctioned form smoke with a fresh request id
   - Document that event de-duplication and runtime status are process-local, so a restart resets those surfaces.

5. **Treat missing live secrets or Railway env as first-class blockers**
   - If live provider credentials, a real Railway target, or deploy env sync are missing, emit a blocked proof bundle instead of pretending the slice passed.
   - The bundle should say exactly what is missing and what the next operator must do.

## Don't Hand-Roll

| Problem | Existing Solution | Why Use It |
|---------|------------------|------------|
| Safe tenant creation/update/deactivate | `scripts/admin/manage-tenant.js` | It already enforces fetch-merge-PUT safety, emits structured redacted JSON, and is the sanctioned S02 operator path. |
| Sanctioned ingress smoke | `bash scripts/test-webhook.sh` | It already proves the real tenant-scoped form ingress and machine-checks `x-tenant-slug` / legacy-route headers. |
| Railway deploy/runtime truth | `docs/railway-runbook.md` + `scripts/verify-s01-runtime-truth.sh` | S01 already froze the Railway contract; S04 should prove it in a real environment, not rewrite it. |
| Stable blocker-safe live-proof artifact pattern | `/home/alonso/projects/speed-to-lead-agent/docs/internal-live-proof-checklist.md` + `/home/alonso/projects/speed-to-lead-agent/artifacts/live-proof/latest/*` | That repo already solved the “real proof or explicit blocker” packaging problem. Reuse the pattern, but adapt it to Setter’s form-led sanctioned flow and current diagnostics surfaces. |
| Runtime lifecycle truth | `src/services/runtime-status.js` + `/admin/runtime/diagnostics` | These are already the deepest truthful surfaces for dependency, worker bootstrap/reconcile, ingress mode, and last runtime failure. |

## Existing Code and Patterns

- `docs/railway-runbook.md` — current Railway-first deploy/update/rollback order. This should remain the contract source; S04 should attach real evidence to it.
- `scripts/admin/manage-tenant.js` — sanctioned tenant lifecycle helper. Use this for live proof mutations so updates stay full-object and redacted.
- `scripts/test-webhook.sh` — sanctioned smoke helper. Strong for ingress identity, insufficient for downstream provider proof.
- `src/index.js` — the real orchestration hotspot. Important S04 facts:
  - `POST /webhook/:tenantSlug/form` triggers qualification, outbound WhatsApp, and CRM sync attempts
  - calendar confirmation happens later through `POST /webhook/:tenantSlug/calendly`
  - worker bootstrap and reconcile loops start in the web process on boot
  - CRM sync and booking-side CRM sync errors are caught and logged instead of failing the request
- `src/services/runtime-status.js` — runtime health state is in-memory and process-local. After a Railway restart, timestamps and `last_error` state reset.
- `src/services/tenant-services-factory.js` — assembles tenant provider clients and defaults CRM/calendar to `hubspot` / `calendly`. Also merges `config.calendar` and `config.booking`, so proof payloads must stay consistent with that seam.
- `src/integrations/messaging/whatsapp.js` — `sendText()` and `markAsRead()` return success objects instead of throwing. A 200 webhook response does not prove message delivery.
- `src/integrations/crm/hubspot.js` — `upsertContact()` returns success/failure, but `syncToCRM()` catches failures at the higher level. Also `createDeal()` / `logEngagement()` are not used as hard proof gates.
- `src/integrations/calendar/calendly.js` + `src/integrations/calendar/booking-manager.js` — booking link generation and actual booking confirmation are separate. Real proof must include the Calendly webhook leg, not just booking-link creation.
- `tests/e2e-full-flow.test.js` — useful prior art for qualification → booking state flow, but it is in-process only and never proves Express routing, Railway deployment, or live provider boundaries.
- `package.json` — `test:e2e` points to `jest.e2e.config.js`, but that file is currently missing. Do not base S04 proof on this script until it is repaired or removed.
- `/home/alonso/projects/speed-to-lead-agent/docs/internal-live-proof-checklist.md` — best prior-art shape for the checklist, artifact bundle, and explicit blocked-state handoff.

## Constraints

- S04 must close `R001` without widening the supported surface. The proof target stays inside `dental`, `med_spa`, `real_estate` on Meta + HubSpot + Calendly.
- The sanctioned ingress proof remains `POST /webhook/:tenantSlug/form`. Do not silently replace it with a different “live proof” ingress unless the milestone contract changes.
- Setter currently has **global** `/admin/runtime/diagnostics`, not the tenant-specific diagnostics surface used in the speed-to-lead repo. S04 evidence will need to combine global runtime diagnostics, redacted helper output, smoke transcripts, and provider-side proof.
- Runtime status and event de-duplication are process-local. Railway restart behavior must be interpreted with that caveat.
- The sanctioned contract says provider credentials are tenant-held, but the code still supports deploy-wide fallback envs for Meta and Calendly secrets (`META_APP_SECRET`, `CALENDLY_WEBHOOK_SIGNING_KEY`, `CALENDLY_EVENT_TYPE_URI`, etc.). S04 should avoid proving through those fallbacks unless they are explicitly labeled as secondary compatibility paths.
- `GET /admin/tenants/:id` returns raw secrets. Do not use it as a proof artifact.
- `secure_env_collect` does not target Railway directly. Real S04 execution will therefore need either:
  - a Railway service whose shared env is already configured, or
  - a checked-in CLI-based env sync step built on locally collected secrets.

## Common Pitfalls

- **Treating `scripts/test-webhook.sh` as end-to-end proof** — it only proves ingress routing and header identity, not provider success.
- **Claiming HubSpot or WhatsApp success from a 200 webhook response** — downstream provider failures are often caught/logged instead of surfacing in the HTTP response.
- **Copying speed-to-lead’s live-proof checklist literally** — Setter’s sanctioned path starts from form ingress, not from a different proof entrypoint.
- **Using `npm run test:e2e` as evidence** — the script currently points at a missing `jest.e2e.config.js` file.
- **Proving with deploy-wide fallback envs instead of tenant-held secrets** — that would weaken the contract S01/S02 already made explicit.
- **Reusing the same event payload after a Railway restart** — in-memory de-duplication resets on process restart; use fresh IDs and timestamps for post-restart smoke.
- **Using raw tenant JSON, unredacted provider payloads, or full phone numbers as proof artifacts** — S04 evidence must stay tenant-safe and shareable.

## Open Risks

- Live provider credentials and Railway env may still be the real blocker. If they are missing, S04 can only produce a truthful blocked bundle.
- The current runtime does not expose durable provider-side success/failure diagnostics for WhatsApp, HubSpot, or Calendly. Provider confirmation may require an operator-side evidence step in the bundle.
- Because several downstream effects are best-effort, a partial proof run can look green unless the checklist forces provider verification and post-booking evidence.
- There is no stable artifact path yet in Setter for Railway proof. Without one, future agents will keep rediscovering the same state manually.
- Same-process workers may look healthy immediately after deploy while the real concern is whether bootstrap/reconcile recovered correctly after Railway lifecycle events. S04 must capture timestamps and not settle for “the app stayed up.”

## Skills Discovered

| Technology | Skill | Status |
|------------|-------|--------|
| Backend / Express runtime | `backend-development` | installed |
| Release / rollout discipline | `release-governance-rollout` | installed |
| Railway | `railwayapp/railway-skills@service` | available via `npx skills add railwayapp/railway-skills@service` |
| Supabase | `supabase/agent-skills@supabase-postgres-best-practices` | available via `npx skills add supabase/agent-skills@supabase-postgres-best-practices` |
| WhatsApp | `gokapso/agent-skills@integrate-whatsapp` | available via `npx skills add gokapso/agent-skills@integrate-whatsapp` |
| HubSpot | `sickn33/antigravity-awesome-skills@hubspot-integration` | available via `npx skills add sickn33/antigravity-awesome-skills@hubspot-integration` |
| Calendly | `composiohq/awesome-claude-skills@calendly-automation` | available via `npx skills add composiohq/awesome-claude-skills@calendly-automation` |

## Sources

- Milestone and requirement ownership from the preloaded M001 roadmap/context/requirements/decisions in this session.
- Runtime/deploy/operator truth surfaces: `docs/railway-runbook.md`, `README.md`, `config/.env.example`, `scripts/admin/manage-tenant.js`, `scripts/test-webhook.sh`, `src/index.js`, `src/routes/admin.js`, `src/services/runtime-status.js`, `src/services/tenant-services-factory.js`, `src/services/tenant-service.js`.
- Current proof/coverage limits: `tests/e2e-full-flow.test.js`, `tests/whatsapp.test.js`, `tests/calendly.test.js`, `tests/runtime-health-diagnostics.test.js`, plus local command results from:
  - `npm test -- --runInBand --runTestsByPath tests/e2e-full-flow.test.js tests/whatsapp.test.js tests/calendly.test.js`
  - `bash scripts/verify-s01-runtime-truth.sh`
  - `railway --version`
  - package sanity check showing `test:e2e` points to missing `jest.e2e.config.js`
- Prior-art live-proof bundle pattern: `/home/alonso/projects/speed-to-lead-agent/docs/internal-live-proof-checklist.md`, `/home/alonso/projects/speed-to-lead-agent/docs/internal/payloads/tenant-live-proof-patch.json`, `/home/alonso/projects/speed-to-lead-agent/artifacts/live-proof/latest/summary.md`, and `/home/alonso/projects/speed-to-lead-agent/.gsd/milestones/M001/slices/S03/S03-SUMMARY.md`.
- Tooling note: Context7 lookup failed in this session because the API key is invalid, and Brave search tooling returned HTTP 422, so external Railway docs were not pulled; this research therefore leans on checked-in contract files plus local repo evidence and prior-art artifacts.
