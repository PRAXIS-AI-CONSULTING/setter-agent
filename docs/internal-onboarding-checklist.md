# Internal Onboarding Checklist

Start with `INDUSTRY_PROFILES.md` for the repo-level packaging contract.
The active M001 package for this operator pack is **Meta + HubSpot + Calendly** for `dental`, `med_spa`, and `real_estate`.
Anything outside that boundary is supported-but-secondary, custom, or migration-only work and should not be presented as equal to the default pack.

Use this checklist when onboarding a tenant onto the **sanctioned internal stack: Meta + HubSpot + Calendly**.

Supported checked-in starters:
- `docs/internal/payloads/tenant-golden-path.json`
- `docs/internal/payloads/tenant-dental.json`
- `docs/internal/payloads/tenant-med_spa.json`
- `docs/internal/payloads/tenant-real_estate.json`

Active wedges for this pack: `dental`, `med_spa`, `real_estate`.

## 1) Preflight

Set the admin helper env in your shell:

```bash
export ADMIN_API_BASE_URL=http://localhost:3000
export ADMIN_API_KEY=replace-with-admin-api-key
```

Rules before you touch a tenant:
- Do not promise parity for supported-but-secondary providers or non-active wedges. This pack is for Meta + HubSpot + Calendly only.
- Unscoped `/webhook/*` aliases are migration-only legacy ingress. Do not use them as onboarding proof.
- Do not share raw tenant detail from `GET /admin/tenants/:id` in handoffs or support threads.
- Do not send a partial nested PUT for `config` or `secrets`; use the helper so every update is a full-object update.

## 2) Pick the starter payload

Choose the closest checked-in payload, copy it locally, and fill in tenant placeholders.

```bash
cp docs/internal/payloads/tenant-dental.json /tmp/acme-dental.json
```

Minimum placeholders to replace:
- tenant slug and display name
- company details and business hours
- `config.booking.calendly_*`
- `secrets.form_webhook_secret`
- `secrets.whatsapp_*`
- `secrets.hubspot_api_key`
- `secrets.meta_app_secret`

## 3) Dry-run the create

```bash
node scripts/admin/manage-tenant.js create \
  --payload /tmp/acme-dental.json \
  --dry-run
```

Expected result:
- structured JSON preview
- redacted secrets
- no tenant mutation yet

## 4) Create the tenant

```bash
node scripts/admin/manage-tenant.js create \
  --payload /tmp/acme-dental.json
```

Save the redacted helper output for the internal handoff.

## 5) Smoke the sanctioned ingress path

Run the tenant-scoped form smoke against the new slug.

```bash
bash scripts/test-webhook.sh \
  --url http://localhost:3000 \
  --tenant acme-dental \
  --secret replace-with-tenant-form-webhook-secret
```

If you want to inspect the request target first:

```bash
bash scripts/test-webhook.sh --dry-run --tenant acme-dental --url http://localhost:3000
```

## 6) Inspect runtime truth

Check the shared runtime first:

```bash
curl http://localhost:3000/health
```

If `/health` is degraded or you need worker/dependency detail:

```bash
curl http://localhost:3000/admin/runtime/diagnostics \
  -H 'X-Admin-Key: replace-with-admin-api-key'
```

Use `/health` and `/admin/runtime/diagnostics` as the proof surfaces. They are the supported inspection path for this pack.

## 7) Handoff package

A clean onboarding handoff should include:
- the redacted `scripts/admin/manage-tenant.js create` output
- the `bash scripts/test-webhook.sh` result for the tenant slug
- the current `/health` result
- the current `/admin/runtime/diagnostics` result if runtime detail mattered

Do **not** paste raw tenant detail from `GET /admin/tenants/:id` into the handoff.

## 8) Escalate to the Railway proof pack for live production evidence

If onboarding now needs a real Railway production proof, stop writing ad hoc notes and route the work through the checked-in proof pack:

- checklist: `docs/internal-railway-proof-checklist.md`
- artifact bundle: `artifacts/railway-proof/latest/`
- verifier: `bash scripts/verify-s04-railway-proof-pack.sh`

Use the proof pack only for the packaged wedge (`dental`, `med_spa`, `real_estate`) on Meta + HubSpot + Calendly. A `200` smoke response alone is not production proof; the live checklist requires provider-side WhatsApp, HubSpot, and Calendly confirmation plus Railway restart/re-smoke and rollback evidence.

If Railway access, tenant-held live secrets, or provider-side confirmation access is missing, leave the bundle blocked and name the missing live prerequisite in `artifacts/railway-proof/latest/summary.md`.

## 9) If you need to change or deactivate the tenant

- Update path: go to `docs/internal-ops-runbook.md`
- Troubleshooting path: go to `docs/internal-troubleshooting-matrix.md`
- Deactivation path: use `node scripts/admin/manage-tenant.js deactivate --tenant-id <id>` from the runbook
