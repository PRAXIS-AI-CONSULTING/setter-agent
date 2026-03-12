# Railway proof timeline

Current state: blocked — missing live prerequisite. Live proof is not executed yet.

- [ ] Deploy or restart Railway — replace with timestamp, actor, and deployment reference.
- [ ] Capture `/health` preflight — replace with timestamp and readiness result.
- [ ] Capture `/admin/runtime/diagnostics` preflight — replace with timestamp, freshness notes, and any redacted `last_error`.
- [ ] Run form smoke via `bash scripts/test-webhook.sh` — replace with timestamp, fresh request id, and `x-tenant-slug` evidence.
- [ ] Confirm WhatsApp on the provider side — replace with the exact verification note.
- [ ] Confirm HubSpot on the provider side — replace with the exact verification note.
- [ ] Confirm Calendly booking and provider-side webhook — replace with booking confirmation and webhook note.
- [ ] Capture post-booking `/admin/runtime/diagnostics` — replace with timestamp and freshness result.
- [ ] Restart Railway and re-smoke — replace with restart timestamp, fresh request id, and post-restart runtime truth.
- [ ] Record rollback evidence — replace with whether rollback was needed, attempted, and the final result.
