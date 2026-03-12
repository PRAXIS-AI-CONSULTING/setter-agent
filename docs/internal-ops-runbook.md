# Internal Ops Runbook

Start with `INDUSTRY_PROFILES.md` for the repo-level packaging contract.
The active M001 package for this runbook is **Meta + HubSpot + Calendly** for `dental`, `med_spa`, and `real_estate`.
Anything outside that boundary is supported-but-secondary, custom, or migration-only work and should not be presented as equal to the default pack.

This is the canonical internal lifecycle procedure for tenant create, update, smoke, support, rollback, and deactivate flows.

## Scope

This runbook is intentionally narrow:
- packaging contract: `INDUSTRY_PROFILES.md`
- active M001 provider path: **Meta + HubSpot + Calendly**
- active M001 wedges: `dental`, `med_spa`, `real_estate`
- sanctioned helper: `scripts/admin/manage-tenant.js`
- sanctioned proof surfaces: `bash scripts/test-webhook.sh`, `GET /health`, `GET /admin/runtime/diagnostics`
- legacy ingress boundary: unscoped `/webhook/*` aliases are migration-only and are not proof for this pack

Do not overstate supported-but-secondary Twilio, Pipedrive, GoHighLevel, Cal.com, or old coaching/generic wedge parity from this pack.

## Required Inputs

Set these env vars before using the helper:

```bash
export ADMIN_API_BASE_URL=http://localhost:3000
export ADMIN_API_KEY=replace-with-admin-api-key
```

Expected operator inputs:
- payload file based on `docs/internal/payloads/*.json`
- tenant id for update/deactivate flows
- tenant form webhook secret for the smoke step

## Golden Rule for Updates

**Never send a partial nested PUT to `/admin/tenants/:id`.**

The admin API replaces top-level `config` and `secrets`. A partial nested PUT can erase untouched provider settings or tenant secrets.

Use `scripts/admin/manage-tenant.js update` only. The helper enforces the safe rule:
1. fetch current tenant with `GET /admin/tenants/:id`
2. deep-merge your requested `config` / `secrets` changes locally
3. send one full-object update with `PUT /admin/tenants/:id`
4. emit redacted JSON that is safe to share internally

Do **not** paste raw tenant detail from `GET /admin/tenants/:id` into support handoffs.

## Create Procedure

1. Copy the closest checked-in starter:

```bash
cp docs/internal/payloads/tenant-golden-path.json /tmp/tenant-create.json
```

2. Replace placeholders with real tenant values.
3. Preview the request:

```bash
node scripts/admin/manage-tenant.js create \
  --payload /tmp/tenant-create.json \
  --dry-run
```

4. Execute the create:

```bash
node scripts/admin/manage-tenant.js create \
  --payload /tmp/tenant-create.json
```

5. Run the sanctioned smoke:

```bash
bash scripts/test-webhook.sh \
  --url http://localhost:3000 \
  --tenant <tenant-slug> \
  --secret <tenant-form-webhook-secret>
```

6. Inspect the runtime:

```bash
curl http://localhost:3000/health
curl http://localhost:3000/admin/runtime/diagnostics -H 'X-Admin-Key: <ADMIN_API_KEY>'
```

## Update Procedure

Use an update payload that contains only the fields you intend to change. The helper will merge it into the current tenant before issuing the full-object update.

1. Prepare an update patch file:

```json
{
  "config": {
    "crm": {
      "pipeline": "replace-with-new-pipeline-id"
    }
  },
  "secrets": {
    "form_webhook_secret": "replace-with-rotated-form-secret"
  }
}
```

2. Preview the merged full-object update:

```bash
node scripts/admin/manage-tenant.js update \
  --tenant-id <tenant-id> \
  --payload /tmp/tenant-update.json \
  --dry-run
```

3. Execute the update:

```bash
node scripts/admin/manage-tenant.js update \
  --tenant-id <tenant-id> \
  --payload /tmp/tenant-update.json
```

4. Re-run:
- `bash scripts/test-webhook.sh`
- `GET /health`
- `GET /admin/runtime/diagnostics`

If the update touched booking, messaging, CRM, or secrets, do not skip the smoke step.

## Deactivate Procedure

Deactivate when the tenant must stop processing new traffic.

1. Preview if needed:

```bash
node scripts/admin/manage-tenant.js deactivate \
  --tenant-id <tenant-id> \
  --dry-run
```

2. Execute:

```bash
node scripts/admin/manage-tenant.js deactivate \
  --tenant-id <tenant-id>
```

3. Record the redacted helper output in the internal case.
4. If the tenant was being used for a live incident, re-check `/health` and `/admin/runtime/diagnostics` to confirm there is no wider runtime issue hiding behind a tenant-specific complaint.

## Rollback Notes

Default rollback order:
1. revert the tenant change with a new helper-driven full-object update based on the last known-good tenant payload
2. rerun `bash scripts/test-webhook.sh`
3. rerun `GET /health`
4. rerun `GET /admin/runtime/diagnostics`

If the issue is broader than one tenant, treat it as a runtime incident and follow runtime truth first instead of editing tenants blindly.

## Railway Production Proof Escalation

Use the S04 proof pack when an operator needs a shareable Railway production proof rather than a normal onboarding/support smoke:

- checklist: `docs/internal-railway-proof-checklist.md`
- artifact bundle: `artifacts/railway-proof/latest/`
- verifier: `bash scripts/verify-s04-railway-proof-pack.sh`

Keep the proof claim inside the packaged wedge only: `dental`, `med_spa`, and `real_estate` on Meta + HubSpot + Calendly. Do not broaden the claim to Twilio, Pipedrive, GoHighLevel, Cal.com, or old coaching/generic wedges.

A `200` smoke response is not enough by itself. The proof stays blocked until WhatsApp, HubSpot, and Calendly are confirmed on the provider side, Railway is restarted and re-smoked with a fresh request id, and the bundle records whether rollback was needed plus the final rollback result.

If Railway access, tenant-held live secrets, or provider-side confirmation access is missing, keep `artifacts/railway-proof/latest/summary.md` in a blocked state with the exact missing live prerequisite.

## Support Surfaces: What Counts and What Does Not

Supported proof surfaces:
- `bash scripts/test-webhook.sh`
- `GET /health`
- `GET /admin/runtime/diagnostics`
- redacted output from `scripts/admin/manage-tenant.js`

Not supported as primary proof:
- raw tenant detail from `GET /admin/tenants/:id`
- `GET /admin/tenants/:id/stats` as a runtime health signal
- archive-only appointment/nurture/reminder history as proof that the current runtime is healthy

Treat `GET /admin/tenants/:id/stats` and similar archive-only read models as context only. They can help explain historical behavior, but they do not replace the sanctioned smoke and diagnostics path.

## Escalation Order

1. `GET /health`
2. `GET /admin/runtime/diagnostics`
3. `bash scripts/test-webhook.sh`
4. helper dry-run or helper update/create/deactivate output
5. only then inspect tenant-specific details, and never hand off raw tenant detail externally or internally without redaction
