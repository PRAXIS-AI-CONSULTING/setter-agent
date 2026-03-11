---
estimated_steps: 4
estimated_files: 4
---

# T03: Replace the smoke path with sanctioned tenant-scoped ingress

**Slice:** S01 — Runtime truth and deploy surfaces
**Milestone:** M001

## Description

Retire the misleading unscoped smoke helper and replace it with an honest, testable path that exercises the sanctioned tenant-scoped form ingress contract.

## Steps

1. Update the ingress contract where needed so tenant-scoped form webhook handling is the default smokeable path and legacy unscoped aliases are explicitly treated as migration-only compatibility.
2. Rewrite `scripts/test-webhook.sh` to require a tenant slug, target `POST /webhook/:tenantSlug/form`, assert the runtime response, and support a CI-safe `--help` or dry-run mode.
3. Wire `package.json` scripts to the honest smoke helper instead of the current misleading route assumptions.
4. Iterate until `tests/runtime-ingress-contract.test.js` passes and the smoke helper exposes the exact sanctioned contract future operators should use.

## Must-Haves

- [ ] The smoke helper targets only the sanctioned tenant-scoped form path by default and does not imply unscoped webhook parity.
- [ ] The ingress test suite proves the tenant-scoped path and legacy-mode boundary in executable assertions.

## Verification

- `npm test -- --runInBand --runTestsByPath tests/runtime-ingress-contract.test.js`
- `bash scripts/test-webhook.sh --help`

## Observability Impact

- Signals added/changed: smoke helper emits explicit request target and pass/fail assertions without dumping secrets or raw lead payloads.
- How a future agent inspects this: run the ingress contract test or invoke the smoke helper help/dry-run output to see the sanctioned webhook contract.
- Failure state exposed: helper exits non-zero on wrong route usage or failed assertions, and tests isolate whether the break is in tenant scoping or legacy compatibility.

## Inputs

- `tests/runtime-ingress-contract.test.js` — failing assertions that define the sanctioned ingress boundary.
- `src/index.js` — existing tenant-scoped and legacy compatibility webhook wiring.
- `scripts/test-webhook.sh` — current misleading smoke helper that must be replaced.

## Expected Output

- `scripts/test-webhook.sh` — honest tenant-scoped smoke helper with assertions and safe help/dry-run mode.
- `package.json` — script entrypoints aligned to the sanctioned smoke path.
- `tests/runtime-ingress-contract.test.js` — passing proof that the sanctioned ingress contract matches runtime behavior.
- `src/index.js` — any minimal ingress-boundary clarification needed to make the contract explicit.
