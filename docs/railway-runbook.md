# Railway Runbook

This project's production contract is a **single Railway web service** running `npm start`, backed by **managed Redis** and **external Supabase**.

## Topology

- **App service:** one Node/Express process that serves public webhooks, `/admin/*`, `/health`, and all worker loops.
- **Redis:** required dependency for conversation state, reminders, nurture, and worker coordination.
- **Supabase:** required dependency for tenant registry and persistence.
- **Ingress contract:** the sanctioned smokeable form path is `POST /webhook/:tenantSlug/form`.
- **Compatibility contract:** unscoped `/webhook/*` aliases are migration-only and must be enabled explicitly with `LEGACY_TENANT_SLUG`.

## Railway Config Truth

Checked-in deploy config lives in [`railway.json`](../railway.json):

- start command: `npm start`
- health check path: `/health`

There is **no separate worker service** in the supported deploy story. If the app is up, the worker bootstrap and reconcile loops live in the same process and are inspectable through `/admin/runtime/diagnostics`.

## Shared Environment Variables

Set these on the Railway service.

| Key | Required | Notes |
| --- | --- | --- |
| `OPENAI_API_KEY` | Yes | Shared default LLM credential unless a tenant overrides it. |
| `OPENAI_MODEL` | No | Defaults to `gpt-4o-mini`. |
| `SUPABASE_URL` | Yes | Required for tenant/admin/data access. |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Required for service-role Supabase access. |
| `REDIS_URL` | Yes | Railway Redis connection URL or equivalent managed Redis URL. |
| `ADMIN_API_KEY` | Yes | Required for `/admin/*`, including runtime diagnostics. |
| `WEBHOOK_VALIDATE_SIGNATURES` | No | Defaults to `true`; set to `false` only for controlled debugging. |
| `REMINDER_POLL_INTERVAL_MS` / `NURTURE_POLL_INTERVAL_MS` / `NOSHOW_POLL_INTERVAL_MS` / `WORKER_RECONCILE_INTERVAL_MS` | No | Worker cadence tuning. |
| `NURTURE_BATCH_SIZE` / `CONVERSATION_TIMEOUT_MINUTES` / `EVENT_DEDUP_TTL_MS` / `EVENT_DEDUP_MAX_SIZE` | No | Runtime behavior tuning. |
| `LEGACY_TENANT_SLUG` | No | Temporary rollback/cutover flag for old unscoped webhook senders. |

Use [`config/.env.example`](../config/.env.example) as the checked-in template.

## Tenant Config and Secrets

Do **not** load tenant/provider credentials into Railway as if they were global platform env.

Keep these per tenant instead:

- `form_webhook_secret`
- Meta / WhatsApp secrets
- Twilio credentials
- CRM credentials (HubSpot / Pipedrive / GoHighLevel)
- Calendar credentials (Calendly / Cal.com)
- SMTP alert credentials
- tenant-specific `openai_api_key`

That keeps the platform contract stable while allowing each tenant to use different providers safely.

## Deploy / Update Procedure

1. Confirm Railway env matches the shared contract above.
2. Confirm the tenant you're going to smoke has a valid `form_webhook_secret` in tenant config/secrets.
3. Deploy:

```bash
railway up
```

4. Wait for Railway to report the service healthy.
5. Run the post-deploy checks below.

## Post-Deploy Checks

### 1) Public health

```bash
curl https://<your-app>/health
```

Healthy expectation:

- HTTP `200`
- `status: "ok"`
- dependency entries for Redis and Supabase
- worker summaries for bootstrap and reconcile
- `ingress.legacy_routes.mode` reflects the current legacy alias state

If Redis or Supabase are down, expect HTTP `503` plus a structured reason for the failing dependency.

### 2) Admin diagnostics

```bash
curl https://<your-app>/admin/runtime/diagnostics \
  -H 'X-Admin-Key: <ADMIN_API_KEY>'
```

Use this to inspect:

- dependency reasons and check timestamps
- worker bootstrap/reconcile phase status and last completion time
- `last_error`
- legacy-route mode and any alias conflict details

### 3) Tenant-scoped ingress smoke

```bash
bash scripts/test-webhook.sh \
  --url https://<your-app> \
  --tenant acme-dental \
  --secret <tenant-form-webhook-secret>
```

Expected assertions:

- HTTP `200`
- `x-tenant-slug=acme-dental`
- no `x-legacy-route-mode` header on the sanctioned route

Use `bash scripts/test-webhook.sh --dry-run --tenant acme-dental --url https://<your-app>` if you want to inspect the exact request target first.

## S04 Railway Production Proof Pack

Use the checked-in proof pack when the job is a real Railway production proof, not just a post-deploy smoke:

- canonical checklist: [`docs/internal-railway-proof-checklist.md`](../docs/internal-railway-proof-checklist.md)
- stable artifact bundle: `artifacts/railway-proof/latest/`
- fast verifier: `bash scripts/verify-s04-railway-proof-pack.sh`

A `200` from `POST /webhook/:tenantSlug/form` is not enough by itself. Real proof requires provider-side confirmation for WhatsApp, HubSpot, and Calendly, then a Railway restart and re-smoke with a fresh request id.

Record the proof outcome in `artifacts/railway-proof/latest/summary.md` and `artifacts/railway-proof/latest/proof-timeline.md`. If the live run degrades the tenant or runtime, record rollback evidence there too. If Railway access, tenant-held live secrets, or provider-side confirmation access is missing, leave the bundle blocked and name the exact missing live prerequisite instead of claiming success.

## Rollback Guidance

Default rollback path:

1. Redeploy or roll back to the last known-good Railway deployment.
2. Re-run `/health`, `/admin/runtime/diagnostics`, and the tenant-scoped smoke helper.
3. Keep the rollback only if those checks return to green.

Compatibility rollback for webhook cutovers:

- If upstream senders are still posting to old unscoped URLs like `/webhook/form`, set `LEGACY_TENANT_SLUG=<tenant-slug>` temporarily.
- Confirm `/admin/runtime/diagnostics` reports `ingress.legacy_routes.mode: "migration-only"`.
- Remove `LEGACY_TENANT_SLUG` after senders are updated to `POST /webhook/:tenantSlug/form`.

Do **not** treat legacy aliases as the long-term contract.

## Support / Triage Order

1. Check `GET /health` first.
2. If degraded, inspect `GET /admin/runtime/diagnostics` with `X-Admin-Key`.
3. If runtime is healthy but ingress is in doubt, run `bash scripts/test-webhook.sh` against the affected tenant.
4. If only legacy senders are failing, inspect `ingress.legacy_routes` before changing routing.
5. If rollback is needed, roll back in Railway first, then re-run health, diagnostics, and smoke.

## Secondary Surfaces

- [`docker-compose.prod.yml`](../docker-compose.prod.yml) is a **local parity/reference file only**. It is not the production orchestrator and should not be treated as the source of deploy truth.
- [`README.md`](../README.md) is the operator-facing overview.
- [`scripts/verify-s01-runtime-truth.sh`](../scripts/verify-s01-runtime-truth.sh) is the CI-safe repo drift check for this contract.
