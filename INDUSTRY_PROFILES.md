# Industry Profiles

This file is the **authoritative M001 support-tier and packaging contract** for this repo.

If `README.md`, `src/prompts/README.md`, `config/client-config*.json`, older planning docs, or historical PRD language says something broader, this file wins.

## Primary package

### Active wedge

The active Setter package for M001 is:

- `dental`
- `med_spa`
- `real_estate`

These are the industries the checked-in prompt packs, operator payload starters, and support docs are expected to match.

### Primary stack

The sanctioned primary stack for the active package is:

- **Meta** for WhatsApp messaging
- **HubSpot** for CRM sync and pipeline ownership
- **Calendly** for booking

The S02 payload pack is the canonical operator proof for this stack:

- `docs/internal/payloads/tenant-dental.json`
- `docs/internal/payloads/tenant-med_spa.json`
- `docs/internal/payloads/tenant-real_estate.json`
- `docs/internal/payloads/tenant-golden-path.json`

If a repo surface disagrees with those payloads or this document, treat that surface as drift.

## Supported-but-secondary providers and wedges

The runtime still contains additional code paths, integrations, or prompt packs beyond the primary package. Those surfaces are **supported-but-secondary**, not equal to the active M001 offer.

### Secondary providers

Examples currently present in code or config shape:

- Twilio SMS
- Cal.com / Cal.com-style booking paths
- Pipedrive
- GoHighLevel

These are real secondary providers, but they are **not** the default sales, onboarding, or support path for M001. They do not have the same operator-pack guarantees as the primary Meta + HubSpot + Calendly stack.

### Secondary wedges

Examples currently present in prompt code:

- `insurance`
- `home_services`
- `consulting`

These secondary wedges can remain available for custom work, migrations, or later commercialization, but they should not be described as the live packaged wedge for M001.

## Legacy ingress and historical surfaces

### Migration-only ingress boundary

Unscoped `/webhook/*` aliases are **migration-only**.

They are disabled by default and only come back when `LEGACY_TENANT_SLUG` is set intentionally for a temporary cutover window. They are not part of the normal onboarding story.

### Historical / reference-only surfaces

The following surfaces may still be useful, but they are **historical** or **reference-only** unless they explicitly align with this package:

- `PRD-setter-agent.md`
- `config/client-config.json`
- `config/client-config.example.json`
- older coaching / agency / high-ticket packaging language

Treat them as background, schema reference, or migration context — not as the live commercial/support contract.

## How sales, ops, and future agents should use this

- Start here for the repo-level package boundary.
- Use the S02 payload starters for concrete tenant onboarding shape.
- Use `README.md` for runtime and operator entrypoints.
- Use `src/prompts/README.md` for prompt-pack coverage.
- Re-run `npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js` if you need executable proof that packaging wording has not drifted.
