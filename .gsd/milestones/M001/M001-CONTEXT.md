# M001: Production-ready delivery foundation — Context

**Gathered:** 2026-03-11
**Status:** Ready for planning

## Project Description

M001 is about making Setter Agent deployable in production by mirroring the delivery posture already chosen in `speed-to-lead-agent`: internal-ops-first, Railway as the first production proof target, and a tight active wedge around `dental`, `med_spa`, and `real_estate`. This is a brownfield hardening milestone, not a blank-slate product build. The repository already contains runtime logic for tenant-scoped lead ingestion, qualification, booking, reminders, nurture, no-show handling, CRM sync, and admin operations. The milestone must convert that broad surface into a truthful, supportable, deployable contract.

## Why This Milestone

Right now the biggest risk is not missing code — it is mismatch. The current Setter PRD still frames the product around coaches, consultants, and agencies, while the commercial and operational strategy is now to mirror the proven `speed-to-lead-agent` wedge. If that mismatch stays unresolved, the repo will keep looking more capable on paper than it is in production reality. M001 exists to lock the real contract, harden the golden path, and make the system safe to deploy and support.

## User-Visible Outcome

### When this milestone is complete, the user can:

- deploy Setter Agent to Railway, onboard a priority tenant, and run the sanctioned golden-path flow without editing core code
- package and sell Setter around `dental`, `med_spa`, and `real_estate` with truthful docs, support boundaries, and operational runbooks

### Entry point / environment

- Entry point: tenant-scoped webhook service (`/webhook/:tenantSlug/*`) plus internal admin API and checked-in ops/runbook assets
- Environment: local dev, CI, and Railway single-service production-like deployment
- Live dependencies involved: WhatsApp, HubSpot, Calendly, Redis, Supabase, OpenAI, Railway, email/alerting

## Completion Class

- Contract complete means: requirements, docs, env template, prompt/package guidance, smoke tooling, and deployment instructions all match the real runtime and active wedge
- Integration complete means: the tenant-scoped runtime, admin onboarding flow, worker lifecycle, CRM sync, and booking path are wired together coherently on the sanctioned stack
- Operational complete means: internal operators can deploy, onboard, smoke-test, inspect, and support the system through the documented path, including failure visibility and rollback guidance

## Final Integrated Acceptance

To call this milestone complete, we must prove:

- a `dental`, `med_spa`, or `real_estate` tenant can be configured and exercised through the real tenant-scoped runtime on WhatsApp + HubSpot + Calendly
- an internal operator can create or update that tenant via the admin API, follow the runbook, execute the smoke path, and inspect the resulting health/diagnostic signals
- the assembled system works on Railway with truthful deployment assumptions, not only through isolated local tests or aspirational docs

## Risks and Unknowns

- The repo already supports many integrations and behaviors, but M001 must not imply equal hardening across every branch — that would dilute the proof target
- Same-process reminder/nurture/no-show workers are acceptable only if Railway lifecycle assumptions and failure visibility stay honest
- The current product narrative is still split between the old Setter wedge and the mirrored STL wedge, which can create roadmap and support confusion
- Production-readiness depends on docs, smoke flows, diagnostics, and deployment truth as much as on raw code correctness
- Live provider proof may still require real credentials late in the milestone; that should be treated as a final proof dependency, not ignored

## Existing Codebase / Prior Art

- `src/index.js` — main tenant-scoped runtime, webhook ingress, orchestration, health surface, and worker wiring
- `src/routes/admin.js` — internal operator surface for tenant lifecycle and stats
- `src/services/tenant-service.js` — tenant registry and caching boundary
- `src/services/tenant-services-factory.js` — per-tenant dependency assembly for messaging, CRM, calendar, and worker services
- `src/integrations/calendar/booking-manager.js` — active booking seam that must stay truthful to the chosen golden path
- `src/workflows/reminder-engine.js`, `src/workflows/nurture-engine.js`, `src/workflows/noshow-handler.js` — same-process lifecycle workers whose deployment assumptions need explicit proof
- `src/prompts/` — existing prompt-pack seam; now needs active wedge alignment
- `tests/` — broad unit/integration coverage already exists and should be used to prove truth instead of adding cosmetic work
- `README.md`, `config/.env.example`, `railway.json`, `docker-compose.prod.yml` — deployment truth surfaces that must match reality
- `PRD-setter-agent.md` — important history, but no longer the active M001 product contract
- `/home/alonso/projects/speed-to-lead-agent/.gsd/milestones/M001/` — source of truth for the mirrored industry wedge, operational posture, and golden integration stack

> See `.gsd/DECISIONS.md` for all architectural and pattern decisions — it is an append-only register; read it during planning, append to it during execution.

## Relevant Requirements

- R001 — prove the real golden-path tenant flow end-to-end
- R002 — let internal operators onboard and support tenants without code edits
- R003 — make the Railway deployment path truthful and repeatable
- R004 — package the active wedge around `dental`, `med_spa`, and `real_estate`
- R005 — expose failure visibility through health, diagnostics, and smoke outputs
- R006 — state support tiers honestly for secondary providers and deferred wedges

## Scope

### In Scope

- production hardening of the existing brownfield runtime instead of widening the architecture
- internal-ops-first tenant onboarding and support via the admin API, templates, smoke scripts, and runbooks
- Railway-first deployment proof and truthful environment/setup documentation
- active industry packaging for `dental`, `med_spa`, and `real_estate`
- honest support-tier messaging for secondary providers, legacy paths, and deferred wedges

### Out of Scope / Non-Goals

- building a new frontend dashboard in M001
- restoring coaches/consultants/agencies as the primary M001 wedge
- equal production parity across every provider combination in M001
- rewriting the service into a new platform before proving the current one
- treating Docker/VPS and Railway as equally hardened unless proven in a later milestone

## Technical Constraints

- Preserve the current Node.js + Express + Redis + Supabase architecture and extend real seams instead of inventing a parallel platform
- Treat `/webhook/:tenantSlug/*` and the internal admin API as the primary runtime and ops contracts
- Keep claims honest about same-process worker behavior and single-service deployment assumptions
- Use the existing prompt/config/test surfaces where possible; prefer hardening and alignment over new abstraction
- Never market secondary integrations or deferred wedges as equally proven without evidence

## Integration Points

- WhatsApp — primary inbound/outbound messaging path for first production proof
- HubSpot — primary CRM sync path for first production proof
- Calendly — primary booking path for first production proof
- Redis — hot state and scheduled worker coordination
- Supabase — tenant and durable business data boundary
- OpenAI — qualification extraction and response generation
- Railway — first production deployment target
- Email / alerting — operational notification surface
- Twilio, Pipedrive, Cal.com, Facebook, forms, coach/agency/high-ticket prompts — supported surfaces that remain secondary or deferred for M001 proof

## Open Questions

- How much live-provider proof can be exercised safely during M001 versus deferred to a first-client rollout? — Current thinking: S04 should require a real Railway deployment and the strongest safe golden-path proof available
- Are any existing prompt/config packages for dental, med_spa, and real_estate materially weaker than the old Setter wedge? — Current thinking: likely yes, which is why explicit packaging is a dedicated slice
- Do current health/admin surfaces already expose enough operator truth, or will they need augmentation? — Current thinking: expect some hardening work in S01 and S02
