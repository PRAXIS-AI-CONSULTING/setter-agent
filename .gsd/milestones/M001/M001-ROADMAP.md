# M001: Production-ready delivery foundation

**Vision:** Turn Setter Agent into a truthfully deployable, internally operable production package by mirroring the proven speed-to-lead posture: Railway-first deployment, a golden path of WhatsApp + HubSpot + Calendly, and an active wedge around `dental`, `med_spa`, and `real_estate`.

## Success Criteria

- A priority tenant can be created or updated through the admin API and exercised through the real tenant-scoped runtime without editing core code
- The documented Railway deployment path, env contract, health checks, and smoke flow all match the actual runtime behavior
- Internal ops can follow checked-in templates and runbooks to onboard, smoke-test, and troubleshoot a tenant on the sanctioned stack
- The project is packaged explicitly for `dental`, `med_spa`, and `real_estate`, while secondary providers and deferred wedges are positioned honestly
- The assembled system is proven end-to-end in a real Railway environment rather than only through local artifacts

## Key Risks / Unknowns

- Runtime/docs/deploy surfaces may drift from the real brownfield behavior — if truth is off, every downstream slice builds on sand
- The repo exposes more providers and product narratives than M001 can honestly harden — without explicit support tiers, the milestone will over-promise parity
- Same-process workers on Railway may behave differently under lifecycle events than they do in isolated tests — this must be proven, not assumed
- Priority-vertical packaging may lag behind the old Setter narrative — the sales contract can stay muddy unless it is made explicit
- Final production proof depends on real environment assembly, not just unit coverage

## Proof Strategy

- Runtime truth and deploy contract drift → retire in S01 by proving that docs, env/setup, health/readiness, and sanctioned ingress/smoke paths match the real runtime
- Internal operator repeatability → retire in S02 by proving a technical operator can onboard and support a tenant via admin API, templates, and runbooks without code edits
- Commercial wedge ambiguity → retire in S03 by proving the active package is dental / med_spa / real_estate and that secondary providers/wedges are documented honestly
- Multi-boundary production assembly risk → retire in S04 by proving the assembled system works on Railway with the sanctioned tenant flow and real lifecycle checks

## Verification Classes

- Contract verification: targeted tests, lint/build checks, env/deploy path checks, doc/path validation, and artifact existence checks
- Integration verification: tenant-scoped webhook ingress, admin tenant lifecycle, booking/CRM/worker wiring, and smoke execution through the real service entrypoint
- Operational verification: Railway deploy, health/readiness, restart behavior, worker startup assumptions, rollback/support instructions, and operator diagnostics
- UAT / human verification: internal operator can follow the runbook to onboard and validate a priority tenant without tribal knowledge

## Milestone Definition of Done

This milestone is complete only when all are true:

- All four slices are complete and their verification passes
- Active requirements R001 through R006 are covered by completed slice outputs and no active requirement remains unmapped
- The real tenant-scoped entrypoint, admin onboarding path, and sanctioned golden stack are exercised as one assembled system
- The Railway deployment path is proven and its docs/config/rollback guidance match reality
- The project is explicitly sold and supported as a `dental` / `med_spa` / `real_estate` internal-ops-first package, with secondary surfaces documented honestly rather than implied as equally hardened

## Requirement Coverage

- Covers: R001, R002, R003, R004, R005, R006
- Partially covers: none
- Leaves for later: R020, R021, R022, R023
- Orphan risks: live provider credentials and first-client realities still need final S04 proof to fully retire

## Slices

- [ ] **S01: Runtime truth and deploy surfaces** `risk:high` `depends:[]`
  > After this: the repo’s Railway/env/docs/health/smoke contract truthfully matches the real tenant-scoped runtime and can be re-checked locally and in CI.
- [ ] **S02: Internal onboarding and support pack** `risk:medium` `depends:[S01]`
  > After this: an internal operator can create, update, deactivate, smoke-test, and troubleshoot a tenant using checked-in templates, admin API flows, and runbooks without editing core code.
- [ ] **S03: Priority vertical packaging** `risk:medium` `depends:[S01,S02]`
  > After this: `dental`, `med_spa`, and `real_estate` are the explicit active wedge in prompts/config/docs, and secondary providers/wedges are positioned honestly.
- [ ] **S04: Railway production proof** `risk:high` `depends:[S01,S02,S03]`
  > After this: the assembled system is proven on Railway for the sanctioned tenant flow with documented deploy, smoke, diagnostic, and rollback evidence.

## Boundary Map

### S01 → S02

Produces:
- Truthful deployment contract across `README.md`, `config/.env.example`, `railway.json`, and any Railway-first run/deploy instructions
- Sanctioned ingress contract for `/webhook/:tenantSlug/{form,whatsapp,calendly,calcom}` and the related smoke/check surfaces
- Verified health/readiness/diagnostic inspection surface, including the minimum operator-safe signals needed for onboarding and triage
- A bounded statement of what the current runtime actually supports on the golden path versus what remains secondary

Consumes:
- nothing (first slice)

### S02 → S03

Produces:
- Canonical tenant onboarding/update/deactivate payload shapes and admin API usage contract
- Internal runbook/checklist for onboarding, smoke execution, triage, and support escalation
- Operator-facing troubleshooting map tied to health, diagnostics, smoke outputs, and sanctioned paths

Consumes:
- S01’s truthful deployment, ingress, and diagnostics contract

### S03 → S04

Produces:
- Active industry package contract for `dental`, `med_spa`, and `real_estate` across prompts, config, docs, and support messaging
- Explicit support-tier statement for secondary providers, legacy routes, and deferred wedges
- Demoable package assumptions for the sanctioned golden stack and active wedge

Consumes:
- S01’s runtime/deploy truth
- S02’s onboarding and support contract
