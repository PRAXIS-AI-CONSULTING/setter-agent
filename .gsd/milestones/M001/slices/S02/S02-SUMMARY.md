---
id: S02
parent: M001
milestone: M001
provides:
  - Executable internal operator pack for tenant create/update/deactivate, smoke-testing, and troubleshooting without core-code edits
requires:
  - slice: S01
    provides: Truthful Railway/runtime contract plus sanctioned smoke, health, and diagnostics surfaces
affects:
  - S03
  - S04
key_files:
  - scripts/admin/manage-tenant.js
  - docs/internal/payloads/tenant-golden-path.json
  - docs/internal/payloads/tenant-dental.json
  - docs/internal/payloads/tenant-med_spa.json
  - docs/internal/payloads/tenant-real_estate.json
  - docs/internal-onboarding-checklist.md
  - docs/internal-ops-runbook.md
  - docs/internal-troubleshooting-matrix.md
  - tests/operational-onboarding-support-pack.test.js
  - README.md
key_decisions:
  - D014: Safe tenant updates stay fetch-current → deep-merge locally → full PUT with redacted output
  - D016: Canonical onboarding payloads stay pinned to Meta + HubSpot + Calendly because that matches the live runtime seam
  - D017: Supported operator proof runs through the helper, smoke script, /health, and /admin/runtime/diagnostics only
patterns_established:
  - Freeze operator packaging behind one executable contract suite so helper/template/doc drift fails in CI
  - Emit structured redacted JSON from operator helpers so support handoffs stay machine-readable and safe to share
  - Route onboarding and support docs to the same sanctioned proof surfaces the tests verify
observability_surfaces:
  - npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js
  - bash scripts/verify-s01-runtime-truth.sh
  - node scripts/admin/manage-tenant.js --help
  - node scripts/admin/manage-tenant.js create --payload docs/internal/payloads/tenant-dental.json --dry-run
  - bash scripts/test-webhook.sh --help
  - GET /health
  - GET /admin/runtime/diagnostics
drill_down_paths:
  - .gsd/milestones/M001/slices/S02/tasks/T01-SUMMARY.md
  - .gsd/milestones/M001/slices/S02/tasks/T02-SUMMARY.md
  - .gsd/milestones/M001/slices/S02/tasks/T03-SUMMARY.md
  - .gsd/milestones/M001/slices/S02/tasks/T04-SUMMARY.md
duration: 3h35m
verification_result: passed
completed_at: 2026-03-11T22:04:06-03:00
---

# S02: Internal onboarding and support pack

**Shipped a checked-in operator pack that lets internal ops create, update, deactivate, smoke-test, and troubleshoot tenants safely through the existing admin/runtime surfaces without editing core code.**

## What Happened

S02 turned the brownfield admin API and S01 runtime truth into one operator-safe contract.

First, the slice was locked behind `tests/operational-onboarding-support-pack.test.js`, which freezes the exact helper, payload, README, and internal-doc surfaces that must exist for onboarding/support to be real.

Then `scripts/admin/manage-tenant.js` shipped as the sanctioned tenant lifecycle helper. It wraps `POST /admin/tenants`, `PUT /admin/tenants/:id`, and `DELETE /admin/tenants/:id`, requires `ADMIN_API_BASE_URL` and `ADMIN_API_KEY`, supports `--dry-run`, fetches the current tenant before updates, deep-merges nested `config` and `secrets`, and emits structured JSON with recursive secret redaction for both success and failure.

Next, the repo gained the canonical payload pack under `docs/internal/payloads/`: one shared golden-path starter plus `dental`, `med_spa`, and `real_estate` variants. Those starters encode the real tenant shape the runtime consumes today, keep tenant-held secret/provider placeholders intact, and pin the sanctioned stack to Meta + HubSpot + Calendly instead of falling back to generic or secondary-provider framing.

Finally, the slice published the operator documentation pack:
- `docs/internal-onboarding-checklist.md`
- `docs/internal-ops-runbook.md`
- `docs/internal-troubleshooting-matrix.md`
- `README.md` links back to the helper and payload pack

Those docs establish one safe path for create, update, deactivate, smoke, inspect, and support handoff. They explicitly route operators to `bash scripts/test-webhook.sh`, `GET /health`, and `GET /admin/runtime/diagnostics`, and explicitly warn against raw `GET /admin/tenants/:id` handoffs, partial nested `PUT`s, and archive-only stats/history as proof.

## Verification

Passed:
- `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js`
- `bash scripts/verify-s01-runtime-truth.sh`
- `node scripts/admin/manage-tenant.js --help`
- `node scripts/admin/manage-tenant.js create --payload docs/internal/payloads/tenant-dental.json --dry-run` (structured `missing_env` output confirms failure visibility without leaking secrets)
- `bash scripts/test-webhook.sh --help`

Observability surfaces are real and useful:
- the helper exposes actionable structured errors (`missing_env`, `missing_file`, `invalid_json`, `fetch_failed`, `http_error`, `merge_error`)
- the smoke helper documents the sanctioned tenant-scoped ingress and expected assertions
- S01 verification still confirms `/health` and `/admin/runtime/diagnostics` remain the truthful runtime inspection surfaces this slice depends on

## Requirements Advanced

- R001 — Added the operator-safe tenant lifecycle and smoke/troubleshooting packaging that S04 will need to prove the assembled golden path in a real Railway environment.
- R004 — Added wedge-specific onboarding starters for `dental`, `med_spa`, and `real_estate`, which advances the active-package truth that S03 still needs to propagate across the wider product surface.

## Requirements Validated

- R002 — Proven by the green operational contract suite plus the S01 verifier: a technical operator now has a checked-in helper, templates, smoke path, diagnostics path, and runbooks to create, update, deactivate, smoke-test, and troubleshoot a tenant without editing core code.

## New Requirements Surfaced

- none

## Requirements Invalidated or Re-scoped

- none

## Deviations

None.

## Known Limitations

- S03 still has to make the `dental` / `med_spa` / `real_estate` wedge and secondary-support language explicit across the rest of the product surface.
- S04 still has to prove the assembled WhatsApp + HubSpot + Calendly flow on a real Railway environment with live tenant credentials.
- Tenant updates are still protected in the CLI rather than natively in the admin API; if the API later gains a safe patch/redacted detail surface, the helper contract should be simplified around that stronger seam.

## Follow-ups

- S03: audit prompts, config, docs, and support messaging for honest active-wedge / secondary-tier positioning.
- S04: run the sanctioned onboarding flow against a real Railway tenant and preserve deploy/smoke/diagnostic/rollback evidence.

## Files Created/Modified

- `tests/operational-onboarding-support-pack.test.js` — executable contract suite for the full operator pack
- `tests/helpers/onboarding-support-fixtures.js` — fake admin API harness and tenant fixtures for helper proof
- `scripts/admin/manage-tenant.js` — sanctioned tenant lifecycle CLI with safe full-object updates and redacted output
- `docs/internal/payloads/tenant-golden-path.json` — shared golden-path starter
- `docs/internal/payloads/tenant-dental.json` — dental onboarding starter
- `docs/internal/payloads/tenant-med_spa.json` — med spa onboarding starter
- `docs/internal/payloads/tenant-real_estate.json` — real estate onboarding starter
- `docs/internal-onboarding-checklist.md` — shortest-path onboarding checklist
- `docs/internal-ops-runbook.md` — lifecycle runbook for create/update/rollback/deactivate
- `docs/internal-troubleshooting-matrix.md` — symptom-to-surface support routing
- `README.md` — links the operator pack and sanctioned helper/payload surfaces
- `.gsd/REQUIREMENTS.md` — moved R002 from Active to Validated based on slice proof
- `.gsd/milestones/M001/M001-ROADMAP.md` — marked S02 complete
- `.gsd/PROJECT.md` — refreshed current state after slice completion

## Forward Intelligence

### What the next slice should know
- The payload pack already encodes the active wedge. S03 should reuse those files as the ground truth instead of inventing a second wedge definition elsewhere.
- The safest support contract is now explicit: helper output + smoke helper + health + diagnostics. New docs should extend that path, not create parallel proof surfaces.

### What's fragile
- `config.booking` still carries tenant-held Calendly placeholders because that is what the current runtime consumes today — if S03 or S04 changes wording around secrets, do not accidentally document a cleaner contract than the code actually supports.
- The admin API still exposes raw tenant detail and full-object replacement semantics — operators are safe only if the helper/runbook path remains the default.

### Authoritative diagnostics
- `tests/operational-onboarding-support-pack.test.js` — fastest proof that helper/template/doc drift has broken the operator pack
- `bash scripts/verify-s01-runtime-truth.sh` — fastest proof that the underlying deploy/runtime/smoke/diagnostics contract S02 depends on is still honest
- `node scripts/admin/manage-tenant.js ... --dry-run` — safest way to preview lifecycle mutations and inspect redacted structured output

### What assumptions changed
- “Internal ops can just use the admin API directly” — false; the live API shape has real footguns around full-object nested replacement and raw secret exposure, so the checked-in helper and runbooks are part of the product contract, not optional convenience.
