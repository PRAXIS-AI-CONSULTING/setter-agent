---
estimated_steps: 4
estimated_files: 8
---

# T03: Create the stable Railway proof bundle and verifier

**Slice:** S04 — Railway production proof
**Milestone:** M001

## Description

Add the durable artifact surface that future agents will inspect first. This task creates the canonical `artifacts/railway-proof/latest/` bundle, seeds it with tenant-safe blocked placeholders, and adds a verifier script that fails when the bundle is incomplete, unsafe, or drifting away from the sanctioned proof contract.

## Steps

1. Create the required bundle files under `artifacts/railway-proof/latest/`: `summary.md`, `deploy-context.json`, `preflight-health.json`, `preflight-runtime-diagnostics.json`, `smoke-transcript.txt`, `post-booking-runtime-diagnostics.json`, and `proof-timeline.md`.
2. Seed each file with tenant-safe blocked placeholders that clearly distinguish “not yet proven” from “success,” including mandatory proof keywords and blocker wording in `summary.md`.
3. Implement `scripts/verify-s04-railway-proof-pack.sh` to assert required files exist, required keywords/references are present, and obvious secret/PII leakage patterns are rejected.
4. Run the verifier and the contract suite to confirm the proof bundle shape is now real and any remaining failures are about repo doc wiring or live execution rather than missing artifact structure.

## Must-Haves

- [ ] The stable bundle supports both a successful live proof and an explicit blocked handoff without changing paths or file names.
- [ ] The verifier rejects missing files, missing proof keywords, or unsafe redaction failures so artifact drift is machine-detectable.

## Verification

- `bash scripts/verify-s04-railway-proof-pack.sh || true`
- `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js || true`

## Observability Impact

- Signals added/changed: durable proof status, deploy context, preflight diagnostics, smoke transcript, post-booking diagnostics, and timeline artifacts under one stable path.
- How a future agent inspects this: open `artifacts/railway-proof/latest/` first, then run `bash scripts/verify-s04-railway-proof-pack.sh` to catch drift or unsafe content quickly.
- Failure state exposed: blocked proof status, missing live prerequisite notes, and verifier errors for missing evidence or redaction problems.

## Inputs

- T01 contract suite — exact expected file names, keywords, and redaction rules for the bundle.
- S04 research summary — recommended bundle contents, blocked-state semantics, and provider-confirmation caveats.
- Prior-art live-proof bundle pattern from the speed-to-lead repo — stable artifact-path shape adapted to Setter’s Railway/form-led flow.

## Expected Output

- `artifacts/railway-proof/latest/summary.md` — canonical tenant-safe proof summary seeded with blocked-state semantics.
- `artifacts/railway-proof/latest/deploy-context.json`, `preflight-health.json`, `preflight-runtime-diagnostics.json`, `smoke-transcript.txt`, `post-booking-runtime-diagnostics.json`, `proof-timeline.md` — durable bundle placeholders ready to be overwritten by the real proof run.
- `scripts/verify-s04-railway-proof-pack.sh` — executable proof-bundle verifier.
