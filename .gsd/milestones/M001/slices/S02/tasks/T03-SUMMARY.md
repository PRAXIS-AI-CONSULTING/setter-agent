---
id: T03
parent: S02
milestone: M001
provides:
  - Canonical golden-path onboarding payload starters for the shared stack plus dental, med_spa, and real_estate
key_files:
  - docs/internal/payloads/tenant-golden-path.json
  - docs/internal/payloads/tenant-dental.json
  - docs/internal/payloads/tenant-med_spa.json
  - docs/internal/payloads/tenant-real_estate.json
  - tests/operational-onboarding-support-pack.test.js
  - .gsd/DECISIONS.md
key_decisions:
  - D016 pinned the shipped onboarding starters to Meta + HubSpot + Calendly and kept Calendly credentials in config.booking because that is the live runtime seam.
patterns_established:
  - Checked-in onboarding payloads should encode the real tenant config/secrets contract, including placeholder boundaries, instead of reusing legacy generic examples.
  - Operational contract tests should freeze both the active wedge set and the exact sanctioned provider defaults so docs cannot quietly drift back to old support claims.
observability_surfaces:
  - npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js
  - node -e "for (const p of ['docs/internal/payloads/tenant-golden-path.json','docs/internal/payloads/tenant-dental.json','docs/internal/payloads/tenant-med_spa.json','docs/internal/payloads/tenant-real_estate.json']) JSON.parse(require('fs').readFileSync(p,'utf8'));"
  - bash scripts/verify-s01-runtime-truth.sh
duration: 1h30m
verification_result: partial
completed_at: 2026-03-11T21:59:26-03:00
blocker_discovered: false
---

# T03: Add canonical golden-path onboarding payloads

**Added the checked-in onboarding payload pack for the sanctioned Meta + HubSpot + Calendly stack, including shared and wedge-specific starters for dental, med_spa, and real_estate.**

## What Happened

Created `docs/internal/payloads/tenant-golden-path.json` plus dedicated `tenant-dental.json`, `tenant-med_spa.json`, and `tenant-real_estate.json` starters.

The payloads now match the live tenant shape the runtime actually consumes:
- WhatsApp defaults stay under `config.messaging` with tenant-held Meta secrets in `secrets`
- HubSpot stays pinned under `config.crm` with the API token in `secrets`
- Calendly stays pinned under `config.booking`, including the API key and event type URI placeholders the current booking seam reads from tenant config
- landing-page smoke stays enabled through `config.lead_sources.landing_page.enabled`

I also hardened `tests/operational-onboarding-support-pack.test.js` so the payload contract is executable, not implied. The suite now proves:
- the exact payload set exists
- the shipped defaults stay on Meta + HubSpot + Calendly
- the payloads do not drift back to coaching/generic, Twilio, GHL, or Pipedrive-first starters
- tenant secrets remain placeholders instead of live values
- the shared golden-path starter explicitly points operators at the active wedge choices: `dental`, `med_spa`, and `real_estate`

## Verification

Passed:
- `node -e "for (const p of ['docs/internal/payloads/tenant-golden-path.json','docs/internal/payloads/tenant-dental.json','docs/internal/payloads/tenant-med_spa.json','docs/internal/payloads/tenant-real_estate.json']) JSON.parse(require('fs').readFileSync(p,'utf8')); console.log('payload-json-ok');"`
- `bash scripts/verify-s01-runtime-truth.sh`
- payload portion of `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js`

Still failing, as expected for this intermediate task:
- `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js`
  - failure is now isolated to the doc contract (`README.md` missing the new operator-pack links), which is T04 scope

## Diagnostics

Future agents can inspect this work by:
- opening `docs/internal/payloads/*.json`
- rerunning the JSON parse command against the four payload files to catch malformed JSON fast
- rerunning `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js` and checking that only the doc-contract assertions remain red

## Deviations

- Added stronger payload assertions than the original skeleton required so provider defaults, placeholder boundaries, and old-wedge regressions are all machine-checked instead of review-only.

## Known Issues

- The full operational contract suite is still red until T04 ships the onboarding/runbook/troubleshooting docs and README links.
- `med_spa` is now represented in the shipped onboarding payloads, but broader wedge truth across prompts/docs is still owned by later slice work.

## Files Created/Modified

- `docs/internal/payloads/tenant-golden-path.json` — shared sanctioned-stack starter with active-wedge industry placeholder and tenant-held credential placeholders.
- `docs/internal/payloads/tenant-dental.json` — dental starter with dental-specific company hours and qualification defaults.
- `docs/internal/payloads/tenant-med_spa.json` — med spa starter with med spa-specific company hours and qualification defaults.
- `docs/internal/payloads/tenant-real_estate.json` — real estate starter with real estate-specific company hours and qualification defaults.
- `tests/operational-onboarding-support-pack.test.js` — expanded payload coverage to assert provider pinning, placeholder boundaries, and active-wedge coverage.
- `.gsd/DECISIONS.md` — appended D016 documenting why Calendly credentials remain tenant-held in `config.booking` for now.
