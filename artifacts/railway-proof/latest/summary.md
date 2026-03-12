# Railway production proof summary

Execution status: blocked

Reason: missing live prerequisite — the Railway production service at `https://speed-to-lead-production-354d.up.railway.app` returns HTTP `500` with `{"error":"ADMIN_API_KEY not configured"}` on `GET /admin/runtime/diagnostics`, so the sanctioned `scripts/admin/manage-tenant.js` + `/admin/runtime/diagnostics` proof path cannot start truthfully.

## Observed read-only evidence

- Railway deployment / restart status: read-only inspection only; current Railway deployment reference `a374a8b7-fd73-4351-9841-ee740a427e05` on project `perceptive-hope`, service `speed-to-lead`, environment `production`; no deploy or restart was triggered in this task.
- Tenant slug evidence: not selected because the helper-driven tenant preparation step was blocked before a priority tenant could be created or updated.
- Form smoke evidence: `bash scripts/test-webhook.sh` was not executed; without a sanctioned tenant slug + form secret and working admin diagnostics, a live smoke would be misleading.
- WhatsApp provider confirmation: not attempted because the live proof did not reach provider verification.
- HubSpot provider confirmation: not attempted because the live proof did not reach provider verification.
- Calendly provider confirmation: not attempted because the live proof did not reach provider verification.
- Booking confirmation state: booking confirmation not observed because no live smoke or booking run occurred.
- Restart / re-smoke evidence: not executed; no Railway restart or redeploy was triggered while the admin prerequisite was missing.
- Rollback evidence: rollback not needed because no deploy, restart, or tenant mutation was performed in this task.
- Single-service caveat: this Railway proof bundle reflects the current single-service deployment; once `ADMIN_API_KEY` is configured, every restart still needs fresh `/health`, `/admin/runtime/diagnostics`, and sanctioned smoke evidence.

## Next truthful step

1. Set a real `ADMIN_API_KEY` on the Railway `speed-to-lead` production service and redeploy or restart the service.
2. Re-run `GET /admin/runtime/diagnostics` with `X-Admin-Key` and confirm the admin surface is available.
3. Use `scripts/admin/manage-tenant.js` to create or update a packaged-wedge priority tenant, then apply `docs/internal/payloads/tenant-railway-proof-patch.json` through the sanctioned full-object update path.
4. Run `bash scripts/test-webhook.sh` with a fresh request id, then capture provider-side WhatsApp, HubSpot, and Calendly confirmation.
5. Capture post-booking diagnostics, restart/re-smoke evidence, rollback status, and rerun `bash scripts/verify-s04-railway-proof-pack.sh`.
