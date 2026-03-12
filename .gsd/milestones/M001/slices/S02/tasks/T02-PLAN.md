---
estimated_steps: 5
estimated_files: 3
---

# T02: Ship a safe tenant admin helper

**Slice:** S02 — Internal onboarding and support pack
**Milestone:** M001

## Description

Implement the sanctioned operator helper for tenant create, update, and deactivate flows. The helper must wrap the existing admin API safely, prevent partial nested update clobbers, and expose structured redacted output for both success and failure.

## Steps

1. Create `scripts/admin/manage-tenant.js` with discoverable `--help` output and explicit `create`, `update`, and `deactivate` commands.
2. Require admin base URL and admin key env, validate required CLI inputs, and return structured JSON errors for missing env, missing files, invalid payload JSON, and HTTP failures.
3. Implement `create` to submit a checked-in payload file through `POST /admin/tenants` and print a redacted operator-safe result.
4. Implement `update` to fetch the current tenant, deep-merge explicit `config` and `secrets` changes locally, send a full-object `PUT`, and keep secrets redacted in normal output and dry-runs.
5. Implement `deactivate` around `DELETE /admin/tenants/:id`, then make the operational contract suite pass for helper behavior and failure visibility.

## Must-Haves

- [ ] The helper never requires operators to hand-build nested full `config` / `secrets` objects for updates; it fetches current state and performs the merge itself.
- [ ] Normal helper output is structured and redacted so operators can share results without leaking secrets or the admin key.

## Verification

- `npm test -- --runInBand --runTestsByPath tests/operational-onboarding-support-pack.test.js`
- `node scripts/admin/manage-tenant.js --help`

## Observability Impact

- Signals added/changed: structured helper result and error objects for create/update/deactivate, including action, target tenant, and redacted summaries.
- How a future agent inspects this: run the helper with `--help`, `--dry-run`, or failing env inputs to inspect contract behavior without touching the runtime code.
- Failure state exposed: missing env, bad payload path/JSON, fetch failures, and admin HTTP failures become machine-readable helper output instead of stack traces.

## Inputs

- `tests/operational-onboarding-support-pack.test.js` — the failing contract that defines the helper behavior.
- `src/routes/admin.js` — the live admin API routes the helper must wrap exactly.
- `src/services/tenant-service.js` — confirms update/deactivate semantics and why full-object updates matter.

## Expected Output

- `scripts/admin/manage-tenant.js` — operator-safe CLI for create/update/deactivate around the existing admin API.
- `tests/operational-onboarding-support-pack.test.js` / `tests/helpers/onboarding-support-fixtures.js` — passing helper contract coverage.
