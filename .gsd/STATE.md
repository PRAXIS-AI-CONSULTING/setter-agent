# GSD State

**Active Milestone:** M001 — Production-ready delivery foundation
**Active Slice:** S03 — Priority vertical packaging
**Active Task:** Pending reassessment / planning
**Phase:** S02 is closed. The internal onboarding and support pack is complete, R002 is validated, and the next milestone risk is aligning active-wedge and support-tier truth across the remaining product surface.
**Slice Branch:** gsd/M001/S02
**Active Workspace:** /home/alonso/projects/setter-agent
**Next Action:** Start S03 and lock `dental`, `med_spa`, and `real_estate` as the explicit active wedge while documenting secondary providers/legacy paths honestly.
**Last Updated:** 2026-03-11
**Requirements Status:** 3 active · 3 validated · 4 deferred · 4 out of scope

## Recent Decisions

- D001: Active wedge is `dental`, `med_spa`, and `real_estate`
- D002: M001 stays internal-ops-first via the existing admin API and runbooks
- D003: First production proof is WhatsApp + HubSpot + Calendly
- D004: Railway single-service is the first deployment proof target
- D005: Old coach / agency / high-ticket positioning is deferred
- D006: Harden the existing brownfield runtime instead of rewriting it
- D007: S01 proof uses Jest contract tests plus a repo verifier script for runtime/deploy truth
- D008: S01 exposes redacted runtime status through `/health` plus an admin-protected diagnostics route
- D009: Share runtime truth through a singleton runtime-status seam consumed by both public health and admin diagnostics
- D010: Ingress verification relies on response headers that distinguish tenant-scoped handling from migration-only legacy aliases
- D011: Railway env is shared runtime config only; provider credentials stay tenant-held and docker-compose.prod.yml is local parity only
- D012: Worker bootstrap must degrade runtime status when tenant registry fetches fail instead of reporting a false-green zero-tenant runtime
- D013: S02 proof will be one operational contract suite covering the helper, payload starters, and operator docs
- D014: Safe tenant updates use fetch-current → deep-merge locally → full PUT with redacted operator output
- D015: The tenant admin helper emits structured redacted JSON for both success and failure so support handoffs stay machine-readable and shareable
- D016: Canonical onboarding payloads stay pinned to Meta + HubSpot + Calendly, with Calendly credentials remaining tenant-held inside `config.booking` until the runtime contract changes
- D017: Supported operator proof runs through the helper, smoke script, `/health`, and `/admin/runtime/diagnostics`; raw tenant detail and archive-only stats/history are context only

## Blockers

- Final S04 proof will require a real Railway environment and the strongest safe provider-credential exercise available.
- S03 must still close the remaining truth gap around active-wedge packaging and honest secondary-support language.
