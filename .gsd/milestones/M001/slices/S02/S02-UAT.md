# S02: Internal onboarding and support pack — UAT

**Milestone:** M001
**Written:** 2026-03-11

## UAT Type

- UAT mode: artifact-driven
- Why this mode is sufficient: S02 proves an internal operator contract, not a live production deploy. The slice is complete when the checked-in helper, payloads, docs, and executable contract suite all agree on one safe lifecycle path.

## Preconditions

- Dependencies are installed (`npm install` already run in the repo).
- The repo contains the shipped S02 assets under `scripts/admin/`, `docs/internal/`, and `.gsd/milestones/M001/slices/S02/`.
- No live runtime is required for this UAT because the slice proof is contract-based.

## Smoke Test

Run:

1. `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js`
2. **Expected:** all 4 tests pass.

## Test Cases

### 1. Operator helper exposes the sanctioned lifecycle surface

1. Run `node scripts/admin/manage-tenant.js --help`.
2. Confirm the output documents `create`, `update`, `deactivate`, `--payload`, `--tenant-id`, and `--dry-run`.
3. Run `node scripts/admin/manage-tenant.js create --payload docs/internal/payloads/tenant-dental.json --dry-run` without setting admin env vars.
4. **Expected:** the helper returns structured JSON with `ok: false`, `error.code: "missing_env"`, and no leaked secret values.

### 2. Operator pack routes users to the real proof surfaces

1. Read `docs/internal-onboarding-checklist.md`.
2. Read `docs/internal-ops-runbook.md`.
3. Read `docs/internal-troubleshooting-matrix.md`.
4. Confirm they point operators to `bash scripts/test-webhook.sh`, `GET /health`, and `GET /admin/runtime/diagnostics`.
5. Confirm they warn against raw `GET /admin/tenants/:id` handoffs, partial nested `PUT`s, and archive-only proof surfaces.
6. **Expected:** all docs agree on the same sanctioned lifecycle/support path.

### 3. Payload starters match the active onboarding contract

1. Open `docs/internal/payloads/tenant-golden-path.json`.
2. Open the wedge variants: `tenant-dental.json`, `tenant-med_spa.json`, and `tenant-real_estate.json`.
3. Confirm they stay pinned to Meta + HubSpot + Calendly and use placeholders for tenant-held secrets/provider config.
4. **Expected:** the payload pack matches the live tenant shape and does not drift back to generic/coaching, Twilio-first, GHL-first, or Pipedrive-first onboarding.

## Edge Cases

### Partial nested update footgun stays guarded

1. Prepare an update payload that changes only part of `config` or `secrets`.
2. Run the contract suite or inspect the helper behavior through `node scripts/admin/manage-tenant.js update --tenant-id <id> --payload <file> --dry-run` against a safe test environment.
3. **Expected:** the helper fetches the current tenant, deep-merges nested values locally, and previews/sends one full-object `PUT` instead of clobbering sibling keys.

## Failure Signals

- `tests/operational-onboarding-support-pack.test.js` fails.
- `bash scripts/verify-s01-runtime-truth.sh` fails, which means S02 is built on a drifting S01 contract.
- `node scripts/admin/manage-tenant.js ... --dry-run` prints an unstructured stack trace or leaks secrets.
- Internal docs disagree about the sanctioned smoke/health/diagnostics path.
- Payload starters advertise unsupported provider parity or old wedge positioning.

## Requirements Proved By This UAT

- R002 — Confirms internal operators have one checked-in, non-code-edit path for create/update/deactivate, smoke, and troubleshooting through the helper, payloads, and runbooks.

## Not Proven By This UAT

- R001 — This does not prove the assembled WhatsApp + HubSpot + Calendly runtime works end-to-end on Railway.
- R004 — This advances wedge packaging through onboarding payloads, but it does not prove the entire product surface now presents `dental`, `med_spa`, and `real_estate` consistently.
- R006 — This does not fully prove honest support-tier messaging across all secondary providers and legacy paths outside the operator pack.
- Any live provider credential exercise, live tenant creation against a running deployment, or Railway lifecycle behavior under restart/degradation.

## Notes for Tester

This slice is intentionally optimized for future agents and internal operators, not for client-facing UX. Treat the helper, smoke script, `/health`, and `/admin/runtime/diagnostics` as the only authoritative proof surfaces. If you find yourself relying on raw tenant JSON or archive-only stats/history to decide whether onboarding worked, you are outside the supported S02 contract.
