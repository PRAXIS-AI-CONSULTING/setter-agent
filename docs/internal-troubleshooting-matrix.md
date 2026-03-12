# Internal Troubleshooting Matrix

Start with `INDUSTRY_PROFILES.md` for the repo-level packaging contract.
The active M001 package for this matrix is **Meta + HubSpot + Calendly** for `dental`, `med_spa`, and `real_estate`.
Anything outside that boundary is supported-but-secondary, custom, or migration-only work and should not be presented as equal to the default pack.

Use this matrix to route tenant issues to the right proof surface fast.

## First Principles

Always verify in this order:
1. `GET /health`
2. `GET /admin/runtime/diagnostics`
3. `bash scripts/test-webhook.sh`
4. redacted helper output from `scripts/admin/manage-tenant.js`

Unscoped `/webhook/*` aliases are migration-only legacy ingress, not proof for the active pack.
Do **not** use raw tenant detail from `GET /admin/tenants/:id` as a handoff artifact.
Do **not** treat `GET /admin/tenants/:id/stats` or other archive-only read models as proof that the current runtime is healthy.

## Matrix

| Symptom | First check | Next check | What to do |
| --- | --- | --- | --- |
| New tenant was created but inbound form traffic is not proving out | `GET /health` | `bash scripts/test-webhook.sh --tenant <slug> --secret <tenant-form-webhook-secret>` | If `/health` is green but smoke fails, fix tenant onboarding inputs first: slug, form secret, or payload values. |
| `/health` returns `503` | `GET /health` | `GET /admin/runtime/diagnostics` | Treat this as a runtime incident. Inspect dependency reasons for Redis or Supabase and worker failure metadata before touching tenant config. |
| `/health` is green but operators suspect worker trouble | `GET /admin/runtime/diagnostics` | `bash scripts/test-webhook.sh` | Use diagnostics for worker bootstrap/reconcile timestamps and `last_error`; use smoke to prove ingress still routes to the tenant. |
| Tenant update caused new failures | helper dry-run for the same update payload | `GET /admin/runtime/diagnostics` and `bash scripts/test-webhook.sh` | Rebuild the change through the helper so the update is a full-object update, not a partial nested PUT that erased config or secrets. |
| Smoke passes in dry-run but live smoke fails | `bash scripts/test-webhook.sh` without `--dry-run` | `GET /admin/runtime/diagnostics` | Dry-run only proves the request shape. Live smoke is the proof for tenant-scoped ingress. |
| Support asks for proof from historical counters | `GET /health` | `GET /admin/runtime/diagnostics` | Push back. `GET /admin/tenants/:id/stats` and other archive-only views are context, not proof of current runtime health. |
| A handoff thread is about to include the full tenant object | Stop | replace with redacted helper output + health/diagnostics summary | Raw tenant detail from `GET /admin/tenants/:id` is unsafe for support handoffs because it can expose secrets or misleading config snapshots. |
| A request is to debug secondary provider behavior | Confirm the tenant is on Meta + HubSpot + Calendly | if not, clarify support boundary | This pack does not claim hardened parity for Twilio, Pipedrive, GoHighLevel, Cal.com, or old coaching/generic wedges. |
| A stakeholder asks for a shareable Railway production proof | `docs/internal-railway-proof-checklist.md` | `artifacts/railway-proof/latest/summary.md` and `bash scripts/verify-s04-railway-proof-pack.sh` | Route the work through the proof pack. A `200` smoke response alone is not enough; require provider-side WhatsApp, HubSpot, and Calendly confirmation plus restart/re-smoke and rollback evidence. |
| The Railway proof cannot start or finish because live access is missing | `artifacts/railway-proof/latest/summary.md` | `docs/internal-railway-proof-checklist.md` | Keep the proof bundle blocked, name the exact missing live prerequisite, and do not broaden the support claim beyond the packaged wedge. |

## Supported Commands

### Runtime health

```bash
curl http://localhost:3000/health
```

### Runtime diagnostics

```bash
curl http://localhost:3000/admin/runtime/diagnostics \
  -H 'X-Admin-Key: <ADMIN_API_KEY>'
```

### Sanctioned smoke helper

```bash
bash scripts/test-webhook.sh \
  --url http://localhost:3000 \
  --tenant <tenant-slug> \
  --secret <tenant-form-webhook-secret>
```

### Safe tenant helper

```bash
node scripts/admin/manage-tenant.js --help
```

## Unsafe or Insufficient Surfaces

These are not the primary proof path for support:
- `GET /admin/tenants/:id` raw tenant detail
- `GET /admin/tenants/:id/stats`
- appointment history, reminders, nurture queues, or other archive-only views without fresh smoke and diagnostics
- ad hoc curl calls that bypass the checked-in helper/runbooks but then get pasted around without redaction

If an issue cannot be explained by `/health`, `/admin/runtime/diagnostics`, or `bash scripts/test-webhook.sh`, escalate with a redacted helper transcript and a short note about what was already ruled out.
