# Project

## What This Is

Setter Agent is a brownfield multi-tenant appointment-setting backend built on Node.js, Express, Redis, and Supabase. It already has the core runtime pieces for tenant-scoped lead intake, AI qualification, booking, reminders, nurture, CRM sync, and admin operations. The real job now is not inventing more surface area — it is making the existing system truthful, operable, and deployable for production under a clear commercial wedge.

## Core Value

A technical operator can onboard a tenant and run a production-safe appointment-setting flow without editing core code.

## Current State

S01 and S02 are now complete. The repo's Railway-first deploy contract, shared env template, runtime health/diagnostics surfaces, tenant-scoped smoke helper, safe tenant admin helper, canonical onboarding payload starters, and internal operator docs now line up with the real single-service runtime and are covered by executable verification. Requirement R002 is now validated; the remaining milestone risk is packaging and proving the active wedge honestly in S03, then assembling the real Railway production proof in S04.

The authoritative re-check surfaces are now:
- `GET /health`
- `GET /admin/runtime/diagnostics`
- `bash scripts/test-webhook.sh`
- `node scripts/admin/manage-tenant.js --help`
- `tests/runtime-health-diagnostics.test.js`
- `tests/runtime-ingress-contract.test.js`
- `tests/operational-onboarding-support-pack.test.js`
- `bash scripts/verify-s01-runtime-truth.sh`

What remains missing is milestone-level completeness: S03 still has to make the active wedge and support-tier language explicit across the rest of the product surface, and S04 still has to prove the assembled golden path on a real Railway environment with live tenant credentials.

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
