---
estimated_steps: 4
estimated_files: 5
---

# T03: Add canonical golden-path onboarding payloads

**Slice:** S02 — Internal onboarding and support pack
**Milestone:** M001

## Description

Ship the checked-in tenant payload starters operators will actually use. These payloads must match the current runtime config shape, stay aligned to the WhatsApp + HubSpot + Calendly golden path, and provide explicit starters for `dental`, `med_spa`, and `real_estate`.

## Steps

1. Create a shared golden-path payload starter that matches the current tenant config/secrets contract and keeps webhook/provider credentials as tenant-held placeholders.
2. Add `dental`, `med_spa`, and `real_estate` variants that change industry-specific company and qualification defaults without inventing a new runtime shape.
3. Keep the payloads honest about support boundaries by avoiding old coaching/generic positioning and by not presenting secondary providers as equally hardened defaults.
4. Update the operational contract suite so payload existence, shape expectations, and wedge coverage are executable.

## Must-Haves

- [ ] Operators get one copyable payload for the sanctioned golden path plus one starter for each active wedge.
- [ ] Payloads stay consistent with the live config shape consumed by the runtime and keep secrets tenant-held instead of shifting them into shared env.

## Verification

- `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js`
- `node -e "for (const p of ['docs/internal/payloads/tenant-golden-path.json','docs/internal/payloads/tenant-dental.json','docs/internal/payloads/tenant-med_spa.json','docs/internal/payloads/tenant-real_estate.json']) JSON.parse(require('fs').readFileSync(p,'utf8'));"`

## Observability Impact

- Signals added/changed: None in runtime; the payload files become the checked-in operator inputs that a future agent can inspect directly.
- How a future agent inspects this: open the payload starters or run the test suite to confirm the expected wedge set and secret-placeholder boundaries.
- Failure state exposed: missing or malformed payload files fail fast in tests and JSON parsing before an operator hits the admin API.

## Inputs

- `src/services/tenant-services-factory.js` and `src/integrations/calendar/booking-manager.js` research summary — authoritative config shape for messaging, CRM, and calendar wiring.
- `config/client-config.example.json` — legacy/general schema reference that should inform fields but not become the shipped starter.
- `tests/operational-onboarding-support-pack.test.js` — the contract assertions that will freeze the payload set.

## Expected Output

- `docs/internal/payloads/tenant-golden-path.json` — shared sanctioned-stack tenant starter.
- `docs/internal/payloads/tenant-dental.json` — dental starter.
- `docs/internal/payloads/tenant-med_spa.json` — med spa starter.
- `docs/internal/payloads/tenant-real_estate.json` — real estate starter.
- `tests/operational-onboarding-support-pack.test.js` — passing payload coverage.
