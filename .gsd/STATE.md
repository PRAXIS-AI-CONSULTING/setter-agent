# GSD State

**Active Milestone:** M001 — Production-ready delivery foundation
**Active Slice:** S04 — Railway production proof
**Active Task:** T02 complete — Railway live-proof checklist and tenant-held patch are published; next up is T03 stable proof bundle + verifier
**Phase:** S04 is partially closed. The checklist and live-proof patch now satisfy the contract suite, and the remaining red surface is narrowed to the missing `artifacts/railway-proof/latest/` bundle, `scripts/verify-s04-railway-proof-pack.sh`, and the repo-doc wiring that still points nowhere. The next path is to create the blocker-safe bundle/verifier, then wire README/runbooks to that proof pack before attempting the real Railway run.
**Slice Branch:** gsd/M001/S04
**Active Workspace:** /home/alonso/projects/setter-agent
**Next Action:** Execute T03 by creating `artifacts/railway-proof/latest/` plus `scripts/verify-s04-railway-proof-pack.sh`, then rerun the S04 contract suite to confirm failures move from missing bundle structure to the remaining repo-doc wiring only.
**Last Updated:** 2026-03-12
**Requirements Status:** 1 active · 5 validated · 4 deferred · 4 out of scope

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
- D018: S03 proof uses a packaging contract suite plus focused prompt/qualification/scoring regressions
- D019: `INDUSTRY_PROFILES.md` will be the authoritative support-tier surface for active wedge vs secondary vs migration-only positioning
- D020: Active-wedge qualification and scoring specialization stays inside registered prompt packs instead of branching the engines
- D021: `INDUSTRY_PROFILES.md` is the live package boundary; `config/client-config*.json` and `PRD-setter-agent.md` are reference-only or historical surfaces
- D022: Internal operator docs stay subordinate to the repo packaging contract while preserving the S02 helper → smoke → health → diagnostics proof path
- D023: S04 uses a repo-level Railway proof-pack contract suite plus a proof-bundle verifier before the live run
- D024: S04 proof artifacts live at `artifacts/railway-proof/latest/` with one canonical required-file set
- D025: S04 only counts as success with provider-side WhatsApp + HubSpot + Calendly confirmation plus Railway restart/re-smoke evidence; otherwise it records an explicit blocker
- D026: S04 live proof uses a starter-first, tenant-held patch for proof-only verification inputs; deploy-wide fallbacks stay compatibility-only

## Blockers

- Final R001 closure still depends on a real Railway deployment target and tenant-held live provider credentials for the packaged wedge.
- Provider-side confirmation remains partly manual because the current runtime does not expose durable WhatsApp/HubSpot/Calendly success signals on its own.
