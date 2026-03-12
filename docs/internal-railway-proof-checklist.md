# Internal Railway proof checklist

Use this checklist when an operator is preparing a **real Railway production proof** for the packaged M001 wedge. This extends the S02 onboarding flow; it does not replace it.

## Scope

This checklist is the canonical live-proof path only for:

- wedges: `dental`, `med_spa`, `real_estate`
- messaging: `meta`
- CRM: `hubspot`
- booking: `calendly`

If the tenant is outside that boundary, treat the work as supported extension or migration work, not the canonical proof path.

## Important boundary

- Start from the checked-in S02 starter payloads in `docs/internal/payloads/`.
- Create or update tenants only through `scripts/admin/manage-tenant.js`.
- Reuse the existing Railway contract in `docs/railway-runbook.md`.
- Reuse the sanctioned ingress smoke helper: `bash scripts/test-webhook.sh`.
- Reuse the existing runtime proof surfaces: `/health` and `/admin/runtime/diagnostics`.
- Capture proof artifacts under `artifacts/railway-proof/latest/` and verify them with `scripts/verify-s04-railway-proof-pack.sh`.

Do **not** invent a second operator path for live proof.

A `200` response from `POST /webhook/:tenantSlug/form` is **not enough** and does not count as production proof by itself. Live proof is only credible when the operator also confirms WhatsApp, HubSpot, and Calendly on the provider side.

## Live-proof delta

The checked-in starter payloads are sufficient for tenant creation and the sanctioned form smoke, but they are not sufficient for full live proof.

After creating the tenant from the closest starter, apply `docs/internal/payloads/tenant-railway-proof-patch.json` through `scripts/admin/manage-tenant.js update` so the tenant carries the extra live-proof-only inputs the runtime reads today.

The canonical proof path is **tenant-held config and secrets**. Deploy-wide fallback env vars remain compatibility paths only:

- `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
- `META_APP_SECRET`
- `CALENDLY_WEBHOOK_SIGNING_KEY`
- `CALENDLY_EVENT_TYPE_URI`

Treat those as a deploy-wide fallback or compatibility path, not the canonical proof path. Do not move tenant proof secrets into Railway env just to make the proof pass.

## Required prerequisites

Before running live proof, confirm all of the following are true:

1. the target tenant is one of `dental`, `med_spa`, or `real_estate`
2. the tenant is on `meta` + `hubspot` + `calendly`
3. the operator has Railway deploy access
4. the operator has provider-side confirmation access for WhatsApp, HubSpot, and Calendly
5. the tenant has the baseline starter secrets plus the live-proof patch secrets
6. the operator can capture a blocked handoff in `artifacts/railway-proof/latest/` if any live prerequisite is missing

If any prerequisite is missing, stop and record a **blocked** state with the exact missing live prerequisite. Do not mark proof as complete.

## Step 1: choose the starter and prepare the live-proof patch

1. Copy the closest starter from `docs/internal/payloads/tenant-dental.json`, `docs/internal/payloads/tenant-med_spa.json`, `docs/internal/payloads/tenant-real_estate.json`, or `docs/internal/payloads/tenant-golden-path.json`.
2. Replace the starter placeholders with tenant-safe real values.
3. Copy `docs/internal/payloads/tenant-railway-proof-patch.json` to a temporary file and replace the placeholders there too.

Example:

```bash
cp docs/internal/payloads/tenant-dental.json /tmp/acme-dental.json
cp docs/internal/payloads/tenant-railway-proof-patch.json /tmp/acme-dental-proof-patch.json
```

The patch is intentionally small. It layers on top of the S02 starter instead of creating a second full tenant payload.

## Step 2: create or update the tenant through the sanctioned helper

Set the helper env first:

```bash
export ADMIN_API_BASE_URL=https://<railway-app>
export ADMIN_API_KEY=replace-with-admin-api-key
```

Create from the starter if the tenant does not exist yet:

```bash
node scripts/admin/manage-tenant.js create \
  --payload /tmp/acme-dental.json \
  --dry-run

node scripts/admin/manage-tenant.js create \
  --payload /tmp/acme-dental.json
```

Apply the live-proof delta through the sanctioned update path:

```bash
node scripts/admin/manage-tenant.js update \
  --tenant-id <tenant-id> \
  --payload /tmp/acme-dental-proof-patch.json \
  --dry-run

node scripts/admin/manage-tenant.js update \
  --tenant-id <tenant-id> \
  --payload /tmp/acme-dental-proof-patch.json
```

Save the redacted helper output in the proof notes. Do not archive raw `GET /admin/tenants/:id` output.

## Step 3: deploy or restart Railway and capture preflight runtime truth

Follow the deploy order in `docs/railway-runbook.md`.

1. deploy or restart Railway
2. wait for `/health` to return `200`
3. capture `/health`
4. capture `/admin/runtime/diagnostics`

Commands:

```bash
curl https://<railway-app>/health

curl https://<railway-app>/admin/runtime/diagnostics \
  -H 'X-Admin-Key: <ADMIN_API_KEY>'
```

What counts here:

- `/health` shows the service is ready
- `/admin/runtime/diagnostics` shows fresh dependency and worker timestamps
- `last_error` does not show an unresolved startup or reconcile failure

Because this is still a single-service runtime, document the single-service caveat in the proof bundle.

## Step 4: run the sanctioned ingress smoke with a fresh request id

Use the checked-in smoke helper only:

```bash
bash scripts/test-webhook.sh \
  --url https://<railway-app> \
  --tenant <tenant-slug> \
  --secret <tenant-form-webhook-secret>
```

`bash scripts/test-webhook.sh` generates a fresh request id every run. After any Railway restart or retry, rerun the helper so the proof transcript uses fresh request ids instead of replaying an old payload.

What counts here:

- `200` response for the sanctioned route
- `x-tenant-slug=<tenant-slug>`
- no `x-legacy-route-mode`

What does **not** count here:

- a `200` response alone
- an ad hoc curl pasted into chat
- a legacy unscoped `/webhook/*` alias

## Step 5: confirm each downstream provider on the provider side

The operator must confirm all three downstream systems on the provider side:

1. **WhatsApp** — confirm the lead actually received the WhatsApp message in the real Meta-backed flow
2. **HubSpot** — confirm the lead/contact and expected CRM write landed in HubSpot
3. **Calendly** — complete the booking and confirm the Calendly webhook reached Setter

A provider-side confirmation is mandatory for WhatsApp, HubSpot, and Calendly. If even one provider-side confirmation is missing, the proof remains blocked.

## Step 6: capture post-booking evidence

After the Calendly booking is confirmed:

1. capture `/admin/runtime/diagnostics` again
2. update `artifacts/railway-proof/latest/proof-timeline.md`
3. update `artifacts/railway-proof/latest/summary.md`
4. store the supporting JSON/text artifacts in `artifacts/railway-proof/latest/`
5. run `scripts/verify-s04-railway-proof-pack.sh`

The bundle must stay tenant-safe and shareable:

- never store raw tenant JSON
- never store provider tokens or admin keys
- never store full phone numbers
- never paste unredacted provider webhook payloads

## Step 7: lifecycle proof — restart and re-smoke

Production proof is incomplete until Railway lifecycle recovery is checked.

After the first successful proof pass:

1. trigger a Railway restart or deploy
2. wait for `/health` to return `200` again
3. re-check `/admin/runtime/diagnostics` for fresh bootstrap and reconcile timestamps
4. rerun `bash scripts/test-webhook.sh` with a fresh request id
5. reconfirm the operator can still explain the current proof state from `/health`, `/admin/runtime/diagnostics`, and the proof bundle

Document the restart and re-smoke evidence in `artifacts/railway-proof/latest/proof-timeline.md` and `artifacts/railway-proof/latest/summary.md`.

## Step 8: rollback evidence

If the proof attempt degrades the tenant or runtime, record rollback evidence instead of hiding the failure.

Rollback order:

1. roll back or redeploy Railway to the last known-good release
2. if needed, revert the tenant through `scripts/admin/manage-tenant.js update`
3. rerun `/health`
4. rerun `/admin/runtime/diagnostics`
5. rerun `bash scripts/test-webhook.sh`
6. record the rollback result in `artifacts/railway-proof/latest/summary.md`

Proof is only truthful if the bundle says whether rollback was needed, whether it was attempted, and what the final result was.

## Failure routing and blocked-state handling

Use a blocked handoff when live proof cannot be completed.

Common missing live prerequisites:

- missing Railway access or shared runtime env
- missing tenant-held `whatsapp_webhook_verify_token`
- missing tenant-held `calendly_webhook_signing_key`
- missing provider-side confirmation access for WhatsApp, HubSpot, or Calendly
- stale or unknown tenant id/slug mapping
- runtime diagnostics already showing a dependency or worker failure before the smoke starts

When blocked:

- mark the proof as `blocked` or `not executed`
- name the exact missing live prerequisite
- do not claim success in `summary.md`
- leave the next truthful operator step in the bundle

## Final rule

The S04 Railway proof is complete only when one tenant inside the packaged wedge (`dental`, `med_spa`, `real_estate`) has:

- helper-driven tenant setup through `scripts/admin/manage-tenant.js`
- Railway deploy or restart evidence
- `/health` evidence
- `/admin/runtime/diagnostics` evidence
- sanctioned `scripts/test-webhook.sh` smoke evidence
- provider-side confirmation for WhatsApp, HubSpot, and Calendly
- restart and re-smoke evidence with fresh request ids
- rollback evidence or an explicit statement that rollback was not needed
- a tenant-safe artifact bundle at `artifacts/railway-proof/latest/`
