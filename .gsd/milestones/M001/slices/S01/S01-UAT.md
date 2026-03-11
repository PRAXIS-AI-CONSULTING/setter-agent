# S01: Runtime truth and deploy surfaces — UAT

**Milestone:** M001
**Written:** 2026-03-11

## UAT Type

- UAT mode: mixed
- Why this mode is sufficient: S01 is a contract-and-operability slice, so the right proof is a mix of executable repo/runtime verification plus one live degraded-runtime inspection that confirms failures show up truthfully on the sanctioned operator surfaces.

## Preconditions

- Dependencies are installed (`npm install` already run).
- The repo contains the S01 truth surfaces: `README.md`, `docs/railway-runbook.md`, `config/.env.example`, `scripts/test-webhook.sh`, and `scripts/verify-s01-runtime-truth.sh`.
- For live inspection, start the app with any valid `ADMIN_API_KEY`. To exercise failure visibility, it is acceptable to use intentionally broken Redis/Supabase endpoints on a disposable local port.

## Smoke Test

Run the slice proof stack:

```bash
npm test -- --runInBand --runTestsByPath tests/runtime-health-diagnostics.test.js tests/runtime-ingress-contract.test.js
bash scripts/verify-s01-runtime-truth.sh
bash scripts/test-webhook.sh --dry-run --tenant acme-dental
```

If all three pass, the repo contract, runtime health/diagnostics contract, and sanctioned tenant-scoped smoke path are aligned.

## Test Cases

### 1. Repo contract matches Railway single-service truth

1. Run `bash scripts/verify-s01-runtime-truth.sh`.
2. Review the pass output for README, env template, runbook, package scripts, smoke helper, and docker parity checks.
3. **Expected:** the verifier passes without drift and confirms Railway-first deploy truth, admin diagnostics docs, tenant-scoped ingress docs, and demotion of fake production surfaces.

### 2. Runtime health and admin diagnostics expose truthful degraded state

1. Start the app with intentionally broken dependencies, for example:
   ```bash
   PORT=37777 \
   ADMIN_API_KEY=local-runtime-check \
   OPENAI_API_KEY=sk-test \
   SUPABASE_URL=http://127.0.0.1:9 \
   SUPABASE_SERVICE_ROLE_KEY=test-service-role \
   REDIS_URL=redis://127.0.0.1:1 \
   npm start
   ```
2. Run `curl http://127.0.0.1:37777/health | jq '{status, dependencies, workers, ingress}'`.
3. Run `curl -H 'X-Admin-Key: local-runtime-check' http://127.0.0.1:37777/admin/runtime/diagnostics | jq '{status, dependencies, workers, ingress, last_error}'`.
4. **Expected:** `/health` returns degraded dependency truth and summarized worker state; `/admin/runtime/diagnostics` returns deeper redacted failure metadata, including dependency reasons, `workers.bootstrap.status: "down"` when tenant bootstrap cannot load, legacy-route mode, and `last_error`.

### 3. Sanctioned smoke helper targets only tenant-scoped ingress

1. Run `bash scripts/test-webhook.sh --help`.
2. Run `bash scripts/test-webhook.sh --dry-run --url http://127.0.0.1:37777 --tenant acme-dental`.
3. **Expected:** help text documents `--tenant`, and dry-run output shows only `POST /webhook/acme-dental/form` with assertions for `200`, `x-tenant-slug=acme-dental`, and no `x-legacy-route-mode` header.

## Edge Cases

### Worker bootstrap failure is not mistaken for healthy zero-tenant state

1. Start the app with a broken Supabase endpoint as in test case 2.
2. Query `/health` and `/admin/runtime/diagnostics`.
3. **Expected:** worker bootstrap is reported as `down` with `last_error` explaining the tenant fetch failure; the runtime must not look healthy just because zero tenants were loaded.

### Legacy aliases stay migration-only

1. Review `README.md` and `docs/railway-runbook.md`.
2. Confirm `LEGACY_TENANT_SLUG` is documented as temporary compatibility only.
3. **Expected:** unscoped `/webhook/*` aliases are described as migration-only, not as the default ingress contract.

## Failure Signals

- `npm test -- --runInBand --runTestsByPath tests/runtime-health-diagnostics.test.js tests/runtime-ingress-contract.test.js` fails.
- `bash scripts/verify-s01-runtime-truth.sh` reports doc/env/package/deploy drift.
- `/health` returns `200` or `status: "ok"` while Redis/Supabase are intentionally broken.
- `/admin/runtime/diagnostics` omits dependency reasons, worker state, legacy-route mode, or `last_error`.
- `scripts/test-webhook.sh --dry-run` points to `/webhook/form` or does not require `--tenant`.

## Requirements Proved By This UAT

- R003 — Proves the checked-in Railway deploy contract, env template, commands, health path, smoke path, and rollback/support guidance match the actual supported runtime surfaces.
- R005 — Proves operators can inspect truthful degraded dependency state, worker bootstrap failure state, legacy-route mode, and last-error metadata without code spelunking or secret leakage.

## Not Proven By This UAT

- R001 — Does not prove the full WhatsApp + HubSpot + Calendly golden path on a real Railway environment.
- R002 — Does not prove tenant create/update/deactivate and support workflows end-to-end through the admin API.
- R004 — Does not prove the active dental / med_spa / real_estate wedge across prompts/config/docs.
- R006 — Does not fully prove honest support-tier positioning for all secondary providers and non-priority wedges, though it does prove legacy-route and tenant-secret honesty at the deploy surface.

## Notes for Tester

- Trust `/admin/runtime/diagnostics` over raw stderr when intentionally breaking dependencies; the HTTP surface is the authoritative operator signal.
- `scripts/test-webhook.sh --dry-run` is the safe first check when you want to inspect the sanctioned ingress contract without sending traffic.
- This slice is complete when repo verification, contract tests, and the live degraded-runtime inspection all tell the same story.
