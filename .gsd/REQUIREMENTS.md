# Requirements

This file is the explicit capability and coverage contract for the project.

Use it to track what is actively in scope, what has been validated by completed work, what is intentionally deferred, and what is explicitly out of scope.

Guidelines:
- Keep requirements capability-oriented, not a giant feature wishlist.
- Requirements should be atomic, testable, and stated in plain language.
- Every **Active** requirement should be mapped to a slice, deferred, blocked with reason, or moved out of scope.
- Each requirement should have one accountable primary owner and may have supporting slices.
- Research may suggest requirements, but research does not silently make them binding.
- Validation means the requirement was actually proven by completed work and verification, not just discussed.

## Active

### R001 — Golden-path tenant flow is production-provable
- Class: primary-user-loop
- Status: active
- Description: A priority tenant must be able to ingest a lead through the real tenant-scoped runtime and complete the sanctioned production flow on WhatsApp + HubSpot + Calendly.
- Why it matters: Without a real golden-path proof, "ready to deploy" is marketing fiction.
- Source: user
- Primary owning slice: M001/S04
- Supporting slices: M001/S01, M001/S02, M001/S03
- Validation: mapped
- Notes: Final proof must run in the assembled environment, not only through isolated tests.

## Validated

### R004 — The active commercial wedge is dental, med_spa, and real_estate
- Class: differentiator
- Status: validated
- Description: Setter M001 must package and present itself around dental, med_spa, and real_estate as the active industries, with prompts/config/docs aligned to that wedge.
- Why it matters: Clear focus increases sales clarity and prevents product drift.
- Source: user
- Primary owning slice: M001/S03
- Supporting slices: M001/S02, M001/S04
- Validation: validated by M001/S03
- Notes: Proven on 2026-03-11 by passing `npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/prompts.test.js tests/qualification-engine.test.js tests/scoring.test.js tests/operational-onboarding-support-pack.test.js` plus `bash scripts/verify-s01-runtime-truth.sh`, with `med_spa` registered as a first-class prompt and packaging/docs/config surfaces aligned to the `dental` / `med_spa` / `real_estate` wedge.

### R006 — Support tiers are stated honestly
- Class: constraint
- Status: validated
- Description: Secondary providers, legacy paths, and non-priority verticals must be documented honestly as supported-but-secondary or deferred, not implied as equally hardened.
- Why it matters: Overpromising parity is the fastest way to create support debt and churn.
- Source: user
- Primary owning slice: M001/S03
- Supporting slices: M001/S01
- Validation: validated by M001/S03
- Notes: Proven on 2026-03-11 by the same S03 verification set, with `INDUSTRY_PROFILES.md` acting as the canonical support-tier contract and README/internal docs/reference config surfaces explicitly labeling secondary providers and migration-only legacy ingress.

### R003 — Railway deployment path is truthful and repeatable
- Class: launchability
- Status: validated
- Description: The repository must expose a Railway-first deployment path whose env contract, commands, health/readiness checks, and rollback/support guidance match the real runtime.
- Why it matters: A deploy target that cannot be repeated cleanly is not production-ready.
- Source: user
- Primary owning slice: M001/S01
- Supporting slices: M001/S04
- Validation: validated by M001/S01
- Notes: Proven on 2026-03-11 by passing `npm test -- --runInBand --runTestsByPath tests/runtime-health-diagnostics.test.js tests/runtime-ingress-contract.test.js` plus `bash scripts/verify-s01-runtime-truth.sh`, with README/runbook/env/package/deploy surfaces aligned to the single-service Railway runtime.

### R005 — Operators have failure visibility without code spelunking
- Class: failure-visibility
- Status: validated
- Description: Health, diagnostics, smoke outputs, and tenant-safe operational inspection surfaces must expose enough signal for an operator or future agent to localize failures quickly.
- Why it matters: Production systems fail; the difference between workable and unworkable is how fast truth shows up.
- Source: research
- Primary owning slice: M001/S01
- Supporting slices: M001/S02, M001/S04
- Validation: validated by M001/S01
- Notes: Proven on 2026-03-11 by passing runtime contract tests and by live degraded-runtime checks against `/health` and `/admin/runtime/diagnostics`, which now surface redacted dependency reasons, worker state, legacy-route mode, and last-error metadata instead of false-green status.

### R002 — Internal operators can onboard and support tenants without code edits
- Class: admin/support
- Status: validated
- Description: A technical operator must be able to create, update, deactivate, smoke-test, and troubleshoot a tenant through the admin API, checked-in templates, and runbooks.
- Why it matters: M001 is explicitly internal-ops-first, so operability is part of the product.
- Source: user
- Primary owning slice: M001/S02
- Supporting slices: M001/S01, M001/S04
- Validation: validated by M001/S02
- Notes: Proven on 2026-03-11 by passing `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js` plus `bash scripts/verify-s01-runtime-truth.sh`, with the checked-in tenant helper, payload pack, smoke helper, `/health`, `/admin/runtime/diagnostics`, and operator docs freezing the create/update/deactivate/support contract without code edits.

## Deferred

### R020 — Coach / consultant / agency wedge reactivation
- Class: differentiator
- Status: deferred
- Description: Revisit the original Setter positioning around coaches, consultants, agencies, and generic high-ticket services after the mirrored M001 wedge is proven.
- Why it matters: It may still be a viable commercial path, but not the active contract for this milestone.
- Source: user
- Primary owning slice: none
- Supporting slices: none
- Validation: unmapped
- Notes: Deferred to a later milestone rather than silently mixed into M001.

### R021 — Broad provider parity across messaging, CRM, and calendar combinations
- Class: integration
- Status: deferred
- Description: Harden secondary combinations such as Twilio, Pipedrive, Cal.com, and other non-golden-path mixes to the same production level as the primary stack.
- Why it matters: Customers will eventually ask for flexibility, but parity work is expensive and dilutes the first proof.
- Source: user
- Primary owning slice: none
- Supporting slices: none
- Validation: unmapped
- Notes: M001 keeps these supported-but-secondary unless explicitly proven otherwise.

### R022 — Client-facing self-serve operator experience
- Class: admin/support
- Status: deferred
- Description: Provide a client-facing dashboard or self-serve management layer for onboarding, configuration, and diagnostics.
- Why it matters: It may become important later for scale, but internal technical operators are the intended users for M001.
- Source: inferred
- Primary owning slice: none
- Supporting slices: none
- Validation: unmapped
- Notes: Deferred until the internal delivery contract is stable.

### R023 — Queue/service extraction for worker reliability at larger scale
- Class: quality-attribute
- Status: deferred
- Description: Extract reminders, nurture, and no-show work into dedicated queues/workers or multi-service architecture if scale or reliability needs exceed same-process operation.
- Why it matters: Same-process workers are fine for early production, but not a forever architecture.
- Source: research
- Primary owning slice: none
- Supporting slices: none
- Validation: unmapped
- Notes: Only revisit after real production pressure proves the need.

## Out of Scope

### R030 — New frontend dashboard in M001
- Class: anti-feature
- Status: out-of-scope
- Description: Build a brand-new frontend admin or client dashboard during this milestone.
- Why it matters: This prevents avoidable detours away from the API-first delivery contract.
- Source: user
- Primary owning slice: none
- Supporting slices: none
- Validation: n/a
- Notes: Only revisit if the admin API is proven insufficient.

### R031 — Equal production hardening across every provider path in M001
- Class: constraint
- Status: out-of-scope
- Description: Claim or require equal production-readiness across all supported integrations and combinations during this milestone.
- Why it matters: It creates false scope expansion and erodes the golden-path proof.
- Source: user
- Primary owning slice: none
- Supporting slices: none
- Validation: n/a
- Notes: Secondary paths stay secondary until later proof exists.

### R032 — Return M001 positioning to the old Setter audience
- Class: anti-feature
- Status: out-of-scope
- Description: Center M001 sales packaging around coaches, consultants, agencies, or generic high-ticket positioning.
- Why it matters: This prevents the roadmap from drifting away from the confirmed mirrored wedge.
- Source: user
- Primary owning slice: none
- Supporting slices: none
- Validation: n/a
- Notes: The old wedge is deferred, not active.

### R033 — Rewrite the runtime architecture before proving the current one
- Class: constraint
- Status: out-of-scope
- Description: Replace the existing Node.js/Express brownfield runtime with a new platform before the current system is truthfully deployed.
- Why it matters: Rewrites destroy momentum when the real need is proof and operational truth.
- Source: research
- Primary owning slice: none
- Supporting slices: none
- Validation: n/a
- Notes: Harden the existing seams first.

## Traceability

| ID | Class | Status | Primary owner | Supporting | Proof |
|---|---|---|---|---|---|
| R001 | primary-user-loop | active | M001/S04 | M001/S01, M001/S02, M001/S03 | mapped |
| R002 | admin/support | validated | M001/S02 | M001/S01, M001/S04 | validated |
| R003 | launchability | validated | M001/S01 | M001/S04 | validated |
| R004 | differentiator | validated | M001/S03 | M001/S02, M001/S04 | validated |
| R005 | failure-visibility | validated | M001/S01 | M001/S02, M001/S04 | validated |
| R006 | constraint | validated | M001/S03 | M001/S01 | validated |
| R020 | differentiator | deferred | none | none | unmapped |
| R021 | integration | deferred | none | none | unmapped |
| R022 | admin/support | deferred | none | none | unmapped |
| R023 | quality-attribute | deferred | none | none | unmapped |
| R030 | anti-feature | out-of-scope | none | none | n/a |
| R031 | constraint | out-of-scope | none | none | n/a |
| R032 | anti-feature | out-of-scope | none | none | n/a |
| R033 | constraint | out-of-scope | none | none | n/a |

## Coverage Summary

- Active requirements: 1
- Mapped to slices: 1
- Validated: 5
- Unmapped active requirements: 0
