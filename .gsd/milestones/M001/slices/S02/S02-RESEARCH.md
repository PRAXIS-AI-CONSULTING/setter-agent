# M001/S02 — Research

**Date:** 2026-03-11

## Active Requirement Focus

- **Primary owner:** `R002` — internal operators can create, update, deactivate, smoke-test, and troubleshoot a tenant without code edits.
- **Supporting:** `R001` — S02 must package the operator path that S04 will use for the real golden-path proof.
- **Supporting:** `R004` and `R006` — onboarding assets should reinforce the active wedge (`dental`, `med_spa`, `real_estate`) and avoid implying parity for secondary providers.
- **Depends on validated work:** `R005` — S01 already made health and runtime diagnostics truthful; S02 should reuse those surfaces instead of inventing a second inspection path.

## Summary

S02 should be a packaging-and-safety slice, not a new control plane. The repo already has the core operator boundary: `src/routes/admin.js` exposes create, read, update, and deactivate flows for tenants; `src/services/tenant-service.js` persists the tenant registry; `scripts/test-webhook.sh` exercises the sanctioned tenant-scoped form smoke path; and S01 locked `GET /health` plus `GET /admin/runtime/diagnostics` as the truthful runtime inspection surfaces. That means the shortest path to closing `R002` is to ship checked-in templates, helper tooling, and operator docs around the existing API.

The real risk is operator footguns. `PUT /admin/tenants/:id` forwards whole `config` and `secrets` objects to Supabase, so a partial nested update will clobber existing tenant config unless the operator resubmits the full object. `GET /admin/tenants/:id` returns the raw tenant record, including `secrets`, so it is unsafe as a support artifact even though S01's diagnostics route is redacted. The current examples are also misaligned with the active contract: `README.md` documents only tenant creation, and `config/client-config.example.json` is still a coaching/GHL/Twilio-style reference rather than a `dental` / `med_spa` / `real_estate` golden-path starter.

Primary recommendation: keep S02 tightly scoped to an internal onboarding pack built around the real admin/runtime contract. Ship canonical tenant payloads for the golden path, a safe update flow that prevents partial-JSON clobbering, a create/update/deactivate runbook, and a troubleshooting map that routes operators to `/health`, `/admin/runtime/diagnostics`, and `scripts/test-webhook.sh` instead of raw tenant dumps or guesswork.

## Recommendation

Ship S02 as four small, high-leverage operator assets:

1. **Canonical tenant payload templates**
   - one shared golden-path payload for WhatsApp + HubSpot + Calendly
   - one starter per active wedge: `dental`, `med_spa`, `real_estate`
   - keep provider credentials and webhook secrets tenant-held, consistent with S01

2. **Operator-safe admin helper or documented safe procedure**
   - create via `POST /admin/tenants`
   - update via fetch-current → merge locally → full `PUT /admin/tenants/:id`
   - deactivate via `DELETE /admin/tenants/:id`
   - redact `secrets` in normal operator output

3. **Internal onboarding and support docs**
   - onboarding checklist
   - update/deactivate procedure
   - smoke-test flow using `scripts/test-webhook.sh`
   - troubleshooting matrix tied to `/health` and `/admin/runtime/diagnostics`

4. **Operational-contract verification**
   - add a focused test or verifier that freezes the presence and truth of the new helper/docs/templates so S02 cannot drift quietly

If S02 adds code, it should be minimal and operator-safety-oriented. Do not add a dashboard. Do not widen the runtime surface unless research during execution proves there is no tenant-safe way to support a tenant with the current runtime-wide diagnostics.

## Don't Hand-Roll

| Problem | Existing Solution | Why Use It |
|---------|------------------|------------|
| Tenant create/update/deactivate boundary | `src/routes/admin.js` + `src/services/tenant-service.js` | This is already the production operator contract and keeps onboarding on the same path the runtime uses. |
| Sanctioned smoke path | `scripts/test-webhook.sh` | S01 already proved this helper against `POST /webhook/:tenantSlug/form`; S02 should reuse it rather than inventing a second smoke flow. |
| Runtime readiness and failure visibility | `GET /health` + `GET /admin/runtime/diagnostics` | These are the truthful, redacted inspection surfaces S01 locked down. |
| Real provider wiring truth | `src/services/tenant-services-factory.js` + `src/integrations/calendar/booking-manager.js` | These files define what configuration the runtime actually consumes for WhatsApp, HubSpot/Pipedrive/GHL, and Calendly/Cal.com. |
| Baseline config shape reference | `config/client-config.example.json` | Useful as a schema reference, but it must be treated as legacy/general reference, not the shipped S02 onboarding starter. |

## Existing Code and Patterns

- `src/routes/admin.js` — main operator surface. Supports `GET /admin/tenants`, `GET /admin/tenants/:id`, `POST /admin/tenants`, `PUT /admin/tenants/:id`, and `DELETE /admin/tenants/:id`, plus stats/appointments/nurture/reminders/leads. Important: `GET /admin/tenants/:id` returns the raw tenant row, including `secrets`.
- `src/services/tenant-service.js` — tenant registry persistence and cache invalidation. `deactivateTenant(id)` is a soft-delete that sets `status: "disabled"`.
- `src/services/tenant-services-factory.js` — the authoritative per-tenant dependency assembly seam. It shows that the honest golden path is tenant-held WhatsApp credentials, HubSpot credentials, and calendar configuration, with shared env only for runtime-wide concerns like Redis and default OpenAI.
- `src/integrations/calendar/booking-manager.js` — booking config is taken from merged `config.calendar` + `config.booking`. S02 templates should match this shape instead of inventing a new one.
- `src/services/runtime-status.js` — useful for runtime truth, but it is runtime-wide, not tenant-specific. That is good for deploy/support baseline, weaker for per-tenant troubleshooting.
- `scripts/test-webhook.sh` — sanctioned form-only smoke path. It proves ingress identity through `x-tenant-slug` and rejects migration-only ambiguity.
- `README.md` — S01 deploy/runtime truth is good, but the admin API section currently documents create plus reporting endpoints and omits `GET /admin/tenants/:id`, `PUT /admin/tenants/:id`, and `DELETE /admin/tenants/:id` even though those routes exist.
- `config/client-config.example.json` — still points at a coaching/GHL/Twilio-style example. It is useful for field discovery, but it is not aligned with the active M001 wedge or the golden production stack.
- `/home/alonso/projects/speed-to-lead-agent/.gsd/milestones/M001/slices/S02/S02-SUMMARY.md` — good prior-art pattern for shipping a helper + payloads + runbook package around an existing admin/runtime contract.

## Constraints

- S02 must stay **internal-ops-first** through the existing admin API (`D002`). A new dashboard is out of scope.
- Railway env remains **shared runtime config only** (`D011`). Provider credentials and webhook secrets should stay tenant-held.
- The sanctioned smoke path is still only `POST /webhook/:tenantSlug/form`; S02 should not imply WhatsApp, Twilio, or calendar webhook smoke parity.
- `PUT /admin/tenants/:id` replaces top-level `config` and `secrets` objects; there is no deep-merge API contract today.
- Ingress blocks anything not `status === "active"` (`src/index.js`), even though the schema also allows `paused`. S02 docs should be explicit about what operators can expect from `paused` and `disabled`.
- `validateTenantConfig` in `src/routes/admin.js` is intentionally light: it enforces `company.name` and at least one messaging provider, but it does **not** guarantee the golden path is actually onboard-ready.
- Current runtime diagnostics are runtime-wide. If S02 needs tenant-specific operator proof, it either has to add a tenant-safe support surface or compensate with helper/docs discipline.

## Common Pitfalls

- **Treating `PUT /admin/tenants/:id` like a JSON patch** — it is not. Partial nested updates can erase existing `config` or `secrets` data.
- **Using raw `GET /admin/tenants/:id` output in support artifacts** — that route returns unredacted tenant `secrets`.
- **Reusing `config/client-config.example.json` or the README create example as the shipped onboarding starter** — both are still generic/legacy and not aligned to the M001 golden path.
- **Using `/admin/tenants/:id/stats` as proof that a fresh smoke worked** — those stats are Supabase archive/history views, not a live ingress confirmation surface.
- **Assuming `paused` is a supported soft-live mode** — the runtime currently treats non-`active` tenants as unknown/inactive for ingress.
- **Overstating provider parity** — `src/services/tenant-services-factory.js` still supports Twilio, Pipedrive, GHL, and Cal.com, but S02 should package the sanctioned golden path first and label the rest honestly.

## Open Risks

- There is no checked-in S02 operator pack yet, so onboarding depends on tribal knowledge and scattered examples.
- The current operator-safe diagnostics surface is runtime-wide, not tenant-safe and tenant-specific. That may be enough for baseline support, but it is thin for per-tenant troubleshooting.
- Minimal admin validation means operators can create a tenant that passes `POST /admin/tenants` but is not actually ready for HubSpot or Calendly-backed production use.
- Because examples are still legacy/generic, S02 can easily drift into supporting the wrong wedge if it does not pin payloads/docs to `dental`, `med_spa`, and `real_estate`.
- Without an explicit helper or runbook rule, partial updates are likely to cause silent config regressions during support work.

## Skills Discovered

| Technology | Skill | Status |
|------------|-------|--------|
| Express / Node / Redis / admin API ops | `backend-development` | installed |
| Supabase | `supabase/agent-skills@supabase-postgres-best-practices` | available via `npx skills add supabase/agent-skills@supabase-postgres-best-practices` |
| WhatsApp | `gokapso/agent-skills@integrate-whatsapp` | available via `npx skills add gokapso/agent-skills@integrate-whatsapp` |
| HubSpot | `sickn33/antigravity-awesome-skills@hubspot-integration` | available via `npx skills add sickn33/antigravity-awesome-skills@hubspot-integration` |
| Calendly | `composiohq/awesome-claude-skills@calendly-automation` | available via `npx skills add composiohq/awesome-claude-skills@calendly-automation` |
| Railway | `railwayapp/railway-skills@service` | available via `npx skills add railwayapp/railway-skills@service` |

## Sources

- Slice intent, ownership, and handoff expectations — `.gsd/milestones/M001/M001-ROADMAP.md`
- Milestone scope, constraints, and success criteria — `.gsd/milestones/M001/M001-CONTEXT.md`
- Active requirement mapping and validated S01 support surfaces — `.gsd/REQUIREMENTS.md`
- Architectural decisions for operator path and deploy/config boundaries — `.gsd/DECISIONS.md`
- S01 forward intelligence and observability contract — `.gsd/milestones/M001/slices/S01/S01-SUMMARY.md`
- Operator API behavior and validation limits — `src/routes/admin.js`, `tests/admin-api.test.js`, `tests/edge-cases-admin.test.js`
- Tenant lifecycle persistence and update/deactivate semantics — `src/services/tenant-service.js`, `tests/tenant-service.test.js`, `tests/edge-cases-tenant-service.test.js`
- Real tenant dependency wiring and golden-path config expectations — `src/services/tenant-services-factory.js`, `src/integrations/calendar/booking-manager.js`
- Runtime-wide diagnostics shape — `src/services/runtime-status.js`, `tests/runtime-health-diagnostics.test.js`
- Sanctioned ingress smoke behavior — `scripts/test-webhook.sh`, `tests/runtime-ingress-contract.test.js`
- Current onboarding/reference drift points — `README.md`, `config/client-config.example.json`, `supabase/migrations/001_multi_tenant.sql`
- Prior-art packaging pattern — `/home/alonso/projects/speed-to-lead-agent/.gsd/milestones/M001/slices/S02/S02-RESEARCH.md`, `/home/alonso/projects/speed-to-lead-agent/.gsd/milestones/M001/slices/S02/S02-SUMMARY.md`
