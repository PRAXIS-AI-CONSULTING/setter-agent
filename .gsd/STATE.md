# GSD State

**Active Milestone:** M001 — Production-ready delivery foundation
**Active Slice:** S04 — Railway production proof
**Active Task:** T05 complete — the S04 bundle now contains a truthful live blocker captured from Railway: `/health` is up, but `/admin/runtime/diagnostics` returns `ADMIN_API_KEY not configured`, so the sanctioned proof flow cannot start
**Phase:** S04 is complete as a repo deliverable. The proof pack, docs, tests, and verifier are all green, and the stable bundle now records the real operational blocker instead of a placeholder. Further progress is operational, not repository reconstruction.
**Slice Branch:** gsd/M001/S04
**Active Workspace:** /home/alonso/projects/setter-agent
**Next Action:** Configure `ADMIN_API_KEY` on the Railway `speed-to-lead` production service, then rerun the sanctioned T05 flow (`/admin/runtime/diagnostics` -> `scripts/admin/manage-tenant.js` -> `bash scripts/test-webhook.sh` -> provider confirmations -> restart/re-smoke -> rollback note) against the same stable bundle.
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
- D028: README, Railway, onboarding, ops, troubleshooting, and the fast verifier now enforce one shared proof-pack path into the checklist, stable bundle, and verifier

## Blockers

- The linked Railway production service `speed-to-lead` is missing `ADMIN_API_KEY`, so `GET /admin/runtime/diagnostics` returns `{"error":"ADMIN_API_KEY not configured"}` and the sanctioned T05 admin-helper proof path cannot start.
- Provider-side WhatsApp, HubSpot, and Calendly confirmation remain unverified because the proof cannot reach a real tenant smoke/booking run until the Railway admin prerequisite is fixed.
