# Setter Agent

Multi-tenant AI appointment setter. The active M001 package is `dental`, `med_spa`, and `real_estate` on Meta + HubSpot + Calendly.

## Packaging Contract

For the authoritative support-tier and packaging boundary, read [`INDUSTRY_PROFILES.md`](INDUSTRY_PROFILES.md) first.

That document is the repo-level source of truth for:

- the active wedge: `dental`, `med_spa`, `real_estate`
- the sanctioned primary stack: Meta + HubSpot + Calendly
- supported-but-secondary providers and wedges
- migration-only legacy ingress and historical/reference-only surfaces

The checked-in S02 payload pack mirrors that contract:

- [`docs/internal/payloads/tenant-dental.json`](docs/internal/payloads/tenant-dental.json)
- [`docs/internal/payloads/tenant-med_spa.json`](docs/internal/payloads/tenant-med_spa.json)
- [`docs/internal/payloads/tenant-real_estate.json`](docs/internal/payloads/tenant-real_estate.json)
- [`docs/internal/payloads/tenant-golden-path.json`](docs/internal/payloads/tenant-golden-path.json)

## Runtime Truth

- **Railway is the first-class deploy target.** The checked-in deploy contract is one Node/Express service started with `npm start` behind Railway's HTTP edge.
- **This is a single-service runtime.** Public webhooks, the admin API, and background worker loops all run inside the same app process.
- **Redis and Supabase are required runtime dependencies.** `GET /health` returns `200` only when both are up; otherwise it returns `503` with redacted failure reasons.
- **Operator inspection starts with `/health` and `/admin/runtime/diagnostics`.** The admin diagnostics route requires `X-Admin-Key: <ADMIN_API_KEY>`.
- **The sanctioned ingress smoke path is tenant-scoped form intake.** Use `bash scripts/test-webhook.sh --tenant <slug> --secret <tenant-form-webhook-secret>` against `POST /webhook/:tenantSlug/form`.
- **Unscoped `/webhook/*` aliases are migration-only.** They are disabled by default and only come back when `LEGACY_TENANT_SLUG` is set intentionally for a temporary cutover window.

## Local Development

For local development only:

```bash
npm install
cp config/.env.example config/.env
cp config/client-config.example.json config/client-config.json
docker-compose up --build
curl http://localhost:3000/health
```

`config/client-config*.json` is a local reference-only shape sample.
For real tenant onboarding and support packaging, start from the payload pack linked above and the contract in [`INDUSTRY_PROFILES.md`](INDUSTRY_PROFILES.md).

Production deployment guidance lives in [`docs/railway-runbook.md`](docs/railway-runbook.md).

## Shared Runtime Environment Contract

Use [`config/.env.example`](config/.env.example) as the checked-in source of truth for shared platform env.

| Key | Required | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | Yes | Default LLM credential for tenant qualification flows when a tenant does not override it in `secrets`. |
| `OPENAI_MODEL` | No | Default model name; falls back to `gpt-4o-mini`. |
| `SUPABASE_URL` | Yes | Tenant registry and application persistence. |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Service-role access for tenant/admin/runtime operations. |
| `REDIS_URL` | Yes | Shared Redis used by conversation state, reminder, nurture, and worker coordination. |
| `ADMIN_API_KEY` | Yes | Protects `/admin/*`, including `/admin/runtime/diagnostics`. |
| `WEBHOOK_VALIDATE_SIGNATURES` | No | Defaults to `true`; set to `false` only for controlled local debugging. |
| `REMINDER_POLL_INTERVAL_MS`, `NURTURE_POLL_INTERVAL_MS`, `NOSHOW_POLL_INTERVAL_MS`, `WORKER_RECONCILE_INTERVAL_MS` | No | Worker cadence tuning for the single-process runtime. |
| `NURTURE_BATCH_SIZE`, `CONVERSATION_TIMEOUT_MINUTES`, `EVENT_DEDUP_TTL_MS`, `EVENT_DEDUP_MAX_SIZE` | No | Runtime behavior tuning. |
| `LEGACY_TENANT_SLUG` | No | Temporary migration flag that re-enables unscoped webhook aliases for one tenant. |

### Tenant-Held Config and Secrets

Do **not** treat provider credentials as deploy-wide Railway env. Store them per tenant in tenant `config` / `secrets` (via the admin API or direct tenant management) instead.

Examples of tenant-held values for the active package:

- `form_webhook_secret`
- `whatsapp_*` / Meta signing secrets
- `hubspot_*`
- `calendly_*`
- SMTP notification credentials
- tenant-specific `openai_api_key`

Secondary or migration-era values can still exist per tenant, but they are not the primary M001 package:

- `twilio_*`
- `pipedrive_*`, `ghl_*`
- `calcom_*`

That separation keeps the Railway service contract small and honest while still supporting different providers per tenant without pretending they all have equal packaging/support status.

## Operator Checks

### Public health

```bash
curl http://localhost:3000/health
```

Expected behavior:

- `200` when Redis and Supabase are both reachable
- `503` with structured dependency reasons when either dependency is degraded
- summarized worker state and legacy-route mode in the same response

### Admin diagnostics

```bash
curl http://localhost:3000/admin/runtime/diagnostics \
  -H 'X-Admin-Key: your-admin-api-key'
```

Use this when `/health` is degraded or when you need worker bootstrap/reconcile timestamps, dependency reasons, legacy-route state, or the latest runtime error without exposing secrets.

### Tenant-scoped ingress smoke

```bash
bash scripts/test-webhook.sh \
  --url http://localhost:3000 \
  --tenant acme-dental \
  --secret tenant-form-webhook-secret
```

Notes:

- The helper only exercises `POST /webhook/:tenantSlug/form`.
- It asserts `200`, `x-tenant-slug=<tenant>`, and that `x-legacy-route-mode` is absent.
- `--secret` is the tenant's configured form webhook secret, not a shared Railway env var.
- Use `bash scripts/test-webhook.sh --dry-run --tenant <slug>` to inspect the exact request without sending traffic.

## Internal Operator Pack

Use the checked-in operator pack when onboarding or supporting a tenant on the sanctioned internal path defined in [`INDUSTRY_PROFILES.md`](INDUSTRY_PROFILES.md):

- Checklist: [`docs/internal-onboarding-checklist.md`](docs/internal-onboarding-checklist.md)
- Lifecycle runbook: [`docs/internal-ops-runbook.md`](docs/internal-ops-runbook.md)
- Troubleshooting matrix: [`docs/internal-troubleshooting-matrix.md`](docs/internal-troubleshooting-matrix.md)
- Railway proof checklist: [`docs/internal-railway-proof-checklist.md`](docs/internal-railway-proof-checklist.md)
- Safe admin helper: [`scripts/admin/manage-tenant.js`](scripts/admin/manage-tenant.js)
- Payload starters:
  - [`docs/internal/payloads/tenant-golden-path.json`](docs/internal/payloads/tenant-golden-path.json)
  - [`docs/internal/payloads/tenant-dental.json`](docs/internal/payloads/tenant-dental.json)
  - [`docs/internal/payloads/tenant-med_spa.json`](docs/internal/payloads/tenant-med_spa.json)
  - [`docs/internal/payloads/tenant-real_estate.json`](docs/internal/payloads/tenant-real_estate.json)

This pack is intentionally narrow: Meta + HubSpot + Calendly for `dental`, `med_spa`, and `real_estate`.
Use the helper for tenant create/update/deactivate flows so support handoffs stay redacted and updates stay full-object safe.

## Admin API

All admin endpoints require `X-Admin-Key: <ADMIN_API_KEY>`.

Common operator surfaces:

- `GET /admin/runtime/diagnostics`
- `GET /admin/tenants`
- `POST /admin/tenants`
- `GET /admin/tenants/:id/stats`
- `GET /admin/tenants/:id/appointments`
- `GET /admin/tenants/:id/nurture`
- `GET /admin/tenants/:id/reminders`
- `GET /admin/tenants/:id/leads`

Example tenant create request:

```bash
curl -X POST http://localhost:3000/admin/tenants \
  -H 'Content-Type: application/json' \
  -H 'X-Admin-Key: your-admin-api-key' \
  -d '{
    "slug": "acme-dental",
    "name": "Acme Dental",
    "config": {
      "company": { "name": "Acme Dental", "industry": "dental" },
      "messaging": { "whatsapp_provider": "meta" },
      "crm": { "provider": "hubspot", "pipeline": "new-patient-intake" },
      "booking": { "provider": "calendly" }
    },
    "secrets": {
      "form_webhook_secret": "tenant-form-webhook-secret",
      "whatsapp_api_key": "tenant-meta-whatsapp-api-key",
      "hubspot_api_key": "tenant-hubspot-private-app-token",
      "meta_app_secret": "tenant-meta-app-secret"
    }
  }'
```

## Railway Deployment

Railway is the deploy path this repo supports first.

```bash
railway up
```

After each deploy:

1. `curl https://<your-app>/health`
2. `curl https://<your-app>/admin/runtime/diagnostics -H 'X-Admin-Key: ...'`
3. `bash scripts/test-webhook.sh --url https://<your-app> --tenant <slug> --secret <tenant-form-webhook-secret>`

For full deploy, rollback, and support guidance, use [`docs/railway-runbook.md`](docs/railway-runbook.md).

## Railway Production Proof Pack

When a stakeholder asks for a real Railway production proof instead of a basic smoke, route the work through one checked-in path only:

- Checklist: [`docs/internal-railway-proof-checklist.md`](docs/internal-railway-proof-checklist.md)
- Stable artifact bundle: [`artifacts/railway-proof/latest/`](artifacts/railway-proof/latest/)
- Fast verifier: `bash scripts/verify-s04-railway-proof-pack.sh`

Success requires more than a `200` from `POST /webhook/:tenantSlug/form`.
A truthful proof also requires provider-side confirmation for WhatsApp, HubSpot, and Calendly, plus Railway restart/re-smoke evidence with a fresh request id and explicit rollback evidence or a clear statement that rollback was not needed.

If Railway access, tenant-held live secrets, or provider-side confirmation access is missing, leave `artifacts/railway-proof/latest/summary.md` in a blocked state that names the missing live prerequisite instead of writing ad hoc proof notes.

## Legacy Route Compatibility

Legacy unscoped webhook aliases are **not** the sanctioned contract. They are available only when `LEGACY_TENANT_SLUG` is set for a controlled migration window, and diagnostics will report that mode explicitly.

## Testing

```bash
npm test
npm run lint
bash scripts/verify-s01-runtime-truth.sh
```
