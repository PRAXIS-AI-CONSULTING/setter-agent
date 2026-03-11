# Project

## What This Is

Setter Agent is a brownfield multi-tenant appointment-setting backend built on Node.js, Express, Redis, and Supabase. It already has the core runtime pieces for tenant-scoped lead intake, AI qualification, booking, reminders, nurture, CRM sync, and admin operations. The real job now is not inventing more surface area — it is making the existing system truthful, operable, and deployable for production under a clear commercial wedge.

## Core Value

A technical operator can onboard a tenant and run a production-safe appointment-setting flow without editing core code.

## Current State

S01 is now complete. The repo's Railway-first deploy contract, shared env template, runtime health/diagnostics surfaces, and sanctioned tenant-scoped smoke helper all match the real single-service runtime and are covered by executable verification. `GET /health`, `GET /admin/runtime/diagnostics`, `tests/runtime-health-diagnostics.test.js`, `tests/runtime-ingress-contract.test.js`, and `bash scripts/verify-s01-runtime-truth.sh` are now the authoritative truth surfaces for local and CI re-checks.

What remains missing is milestone-level completeness: S02 still has to package tenant onboarding/update/deactivate and support runbooks, S03 still has to make the active wedge and support-tier language explicit, and S04 still has to prove the assembled golden path on a real Railway environment with live tenant credentials.

## Architecture / Key Patterns

- Single Node.js + Express runtime with tenant-scoped webhook ingress at `/webhook/:tenantSlug/:source`
- Internal admin API for tenant lifecycle and operational inspection
- Redis for hot state and scheduled worker coordination; Supabase for durable tenant and business data
- TenantService + TenantServicesFactory as the core multi-tenant configuration boundary
- Prompt-pack specialization by industry instead of hard-forking runtime behavior per tenant
- Same-process workers for reminders, nurture, and no-show handling — acceptable for M001 only if deployment claims stay honest
- Railway and Docker surfaces already exist and should be hardened, not replaced

## Capability Contract

See `.gsd/REQUIREMENTS.md` for the explicit capability contract, requirement status, and coverage mapping.

## Milestone Sequence

- [ ] M001: Production-ready delivery foundation — Mirror the speed-to-lead deployment contract so Setter is internally operable, truthfully documented, and ready for Railway production proof on the priority wedge.
- [ ] M002: Expansion beyond the golden path — Revisit deferred wedges, broader provider parity, and any self-serve/operator UX only after M001 is proven in production.
