---
id: T03
parent: S01
milestone: M001
provides:
  - Honest tenant-scoped smoke tooling plus executable ingress proof for the sanctioned form webhook path
key_files:
  - scripts/test-webhook.sh
  - src/index.js
  - tests/runtime-ingress-contract.test.js
  - package.json
key_decisions:
  - Emit machine-checkable ingress headers so smoke tooling can distinguish sanctioned tenant-scoped traffic from migration-only aliases
patterns_established:
  - Smoke helpers should exercise only sanctioned runtime paths and assert route identity via stable response headers instead of relying on implied URL conventions
observability_surfaces:
  - POST /webhook/:tenantSlug/form
  - x-tenant-slug response header
  - x-legacy-route-mode response header on migration-only aliases
  - bash scripts/test-webhook.sh --help
  - bash scripts/test-webhook.sh --dry-run --tenant <slug>
duration: 45m
verification_result: passed
completed_at: 2026-03-11
blocker_discovered: false
---

# T03: Replace the smoke path with sanctioned tenant-scoped ingress

**Replaced the misleading unscoped smoke helper with a tenant-required form-ingress probe and made legacy alias usage explicitly observable.**

## What Happened

I updated the ingress boundary so tenant-resolved webhook requests now emit `x-tenant-slug`, while only migration-only compatibility aliases emit `x-legacy-route-mode: migration-only`. That makes the runtime answer the key question directly: did this request hit the sanctioned tenant-scoped path, or did it rely on a compatibility shim?

I then rewrote `scripts/test-webhook.sh` from a multi-source legacy helper into a single-purpose smoke tool for `POST /webhook/:tenantSlug/form`. The new helper requires `--tenant`, never targets the unscoped alias, supports `--help` and `--dry-run`, and performs explicit assertions against the runtime response without printing secrets or the raw lead payload.

Finally, I tightened the ingress contract test so the sanctioned path proves the tenant header is present and the legacy-mode header is absent, and I added package entrypoints for quick help/dry-run use without changing the canonical `test:webhook` script target.

## Verification

- Passed: `npm test -- --runInBand --runTestsByPath tests/runtime-ingress-contract.test.js`
- Passed: `bash scripts/test-webhook.sh --help`
- Passed: `bash scripts/test-webhook.sh --dry-run --tenant acme-dental`
- Passed: `npm test -- --runInBand --runTestsByPath tests/runtime-health-diagnostics.test.js tests/runtime-ingress-contract.test.js`
- Partial slice check: `bash scripts/verify-s01-runtime-truth.sh` still fails, but only on remaining T04 repo-surface drift (`README.md`, `config/.env.example`, missing Railway runbook, stale deploy/package/docker references). The smoke-helper-specific verifier checks now pass.

## Diagnostics

- Use `bash scripts/test-webhook.sh --help` to see the sanctioned smoke contract and required inputs.
- Use `bash scripts/test-webhook.sh --dry-run --tenant <slug>` to inspect the exact request target and assertions without sending traffic.
- Use `bash scripts/test-webhook.sh --tenant <slug> --secret <value>` against a running app to assert `200`, `x-tenant-slug=<slug>`, and absence of `x-legacy-route-mode`.
- Re-run `npm test -- --runInBand --runTestsByPath tests/runtime-ingress-contract.test.js` to isolate sanctioned ingress vs migration-only legacy behavior.

## Deviations

- Added `x-tenant-slug` on all tenant-resolved webhook responses, not just legacy aliases, so the sanctioned smoke helper has a stable runtime signal to assert against.

## Known Issues

- `scripts/verify-s01-runtime-truth.sh` still reports T04 drift outside this task: missing `LEGACY_TENANT_SLUG` env template entry, README/railway runbook gaps, a broken deploy script reference in `package.json`, and stale docker env-file wiring.

## Files Created/Modified

- `scripts/test-webhook.sh` — replaced the old unscoped multi-source helper with a tenant-required, assertion-driven form smoke tool plus help/dry-run modes
- `src/index.js` — added ingress response headers that distinguish sanctioned tenant-scoped handling from migration-only compatibility aliases
- `tests/runtime-ingress-contract.test.js` — strengthened the executable ingress boundary to assert tenant identity and legacy-mode absence/presence
- `package.json` — added help/dry-run script entrypoints aligned to the sanctioned smoke helper
- `.gsd/DECISIONS.md` — recorded the ingress-header decision future tasks should preserve
