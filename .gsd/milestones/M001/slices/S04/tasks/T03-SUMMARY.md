---
id: T03
parent: S04
milestone: M001
provides:
  - Stable tenant-safe Railway proof bundle placeholders at `artifacts/railway-proof/latest/`
  - Fast verifier for S04 proof-pack completeness, keyword coverage, and redaction safety
key_files:
  - artifacts/railway-proof/latest/summary.md
  - artifacts/railway-proof/latest/deploy-context.json
  - artifacts/railway-proof/latest/preflight-health.json
  - artifacts/railway-proof/latest/preflight-runtime-diagnostics.json
  - artifacts/railway-proof/latest/smoke-transcript.txt
  - artifacts/railway-proof/latest/post-booking-runtime-diagnostics.json
  - artifacts/railway-proof/latest/proof-timeline.md
  - scripts/verify-s04-railway-proof-pack.sh
  - .gitignore
key_decisions:
  - D027: Reuse `tests/helpers/railway-production-proof-pack-fixtures.js` inside the verifier so the fast repo check and Jest suite share one proof-bundle contract.
patterns_established:
  - Seed proof bundles with a blocked-but-truthful placeholder state, then overwrite the same stable files during the real Railway proof run.
observability_surfaces:
  - artifacts/railway-proof/latest/
  - bash scripts/verify-s04-railway-proof-pack.sh
  - npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js
  - bash scripts/verify-s01-runtime-truth.sh
duration: 1h
verification_result: passed
completed_at: 2026-03-12
blocker_discovered: false
---

# T03: Create the stable Railway proof bundle and verifier

**Added the stable Railway proof bundle, seeded it with blocked-safe placeholders, and shipped a verifier that catches drift and redaction failures before any live proof claim.**

## What Happened

I created the canonical `artifacts/railway-proof/latest/` bundle with all required files: `summary.md`, `deploy-context.json`, `preflight-health.json`, `preflight-runtime-diagnostics.json`, `smoke-transcript.txt`, `post-booking-runtime-diagnostics.json`, and `proof-timeline.md`.

Each file is now a tenant-safe blocked placeholder instead of a fake-green scaffold. The bundle explicitly says the proof is blocked/not executed until a real Railway run happens, names the missing live prerequisite handoff, preserves the sanctioned proof references (`/health`, `/admin/runtime/diagnostics`, `bash scripts/test-webhook.sh`, provider confirmations, restart/re-smoke, rollback), and avoids raw secrets, admin keys, provider tokens, full phone numbers, or raw tenant JSON.

I also added `scripts/verify-s04-railway-proof-pack.sh`. The verifier reuses the shared fixture contract from `tests/helpers/railway-production-proof-pack-fixtures.js`, so the fast shell check and the Jest suite enforce the same required files, summary/timeline keywords, smoke evidence markers, JSON parseability, blocked-state semantics, and leakage patterns.

Because `artifacts/` was globally ignored, I narrowed `.gitignore` so this checked-in proof bundle is versioned while the rest of `artifacts/` stays ignored. After that, the S04 contract suite moved exactly where T03 wanted it: all bundle-related assertions are green, and the only remaining failure is the repo-doc wiring reserved for T04.

## Verification

- Passed: `bash scripts/verify-s04-railway-proof-pack.sh`
- Partial slice progress as expected: `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js || true`
  - bundle contract: passed
  - summary contract: passed
  - artifact safety contract: passed
  - remaining failure: repo doc wiring (`README.md` and follow-on doc updates for T04)
- Passed: `bash scripts/verify-s01-runtime-truth.sh`

## Diagnostics

Future agents should inspect this work in this order:

1. Open `artifacts/railway-proof/latest/summary.md` to see whether the proof is blocked or live.
2. Read the sibling JSON/text artifacts in `artifacts/railway-proof/latest/` for deploy context, preflight health/diagnostics, smoke transcript, post-booking diagnostics, and timeline state.
3. Run `bash scripts/verify-s04-railway-proof-pack.sh` to catch missing files, missing proof keywords, invalid JSON, or unsafe redaction drift.
4. Run `npm test -- --runInBand --runTestsByPath tests/railway-production-proof-pack.test.js` to confirm whether only the remaining repo-doc wiring is still red.

## Deviations

- Updated `.gitignore` so the canonical S04 proof bundle can be committed while other transient artifact directories remain ignored. This was required to make the task’s expected output durable in git.

## Known Issues

- `tests/railway-production-proof-pack.test.js` still fails on repo doc wiring because `README.md` and the Railway/operator docs do not yet point to the new proof checklist, proof bundle path, and verifier. That work is intentionally left for T04.

## Files Created/Modified

- `artifacts/railway-proof/latest/summary.md` — blocked-safe proof summary with mandatory Railway/provider/restart/rollback wording.
- `artifacts/railway-proof/latest/deploy-context.json` — redacted deploy-context placeholder for the stable proof bundle.
- `artifacts/railway-proof/latest/preflight-health.json` — placeholder `/health` capture surface.
- `artifacts/railway-proof/latest/preflight-runtime-diagnostics.json` — placeholder preflight diagnostics snapshot with redacted auth marker.
- `artifacts/railway-proof/latest/smoke-transcript.txt` — sanctioned smoke transcript placeholder with request-id and `x-tenant-slug` evidence markers.
- `artifacts/railway-proof/latest/post-booking-runtime-diagnostics.json` — placeholder post-booking diagnostics snapshot.
- `artifacts/railway-proof/latest/proof-timeline.md` — canonical proof timeline scaffold covering deploy, smoke, providers, restart, and rollback.
- `scripts/verify-s04-railway-proof-pack.sh` — fast verifier for proof-bundle completeness, keyword coverage, JSON shape, and redaction safety.
- `.gitignore` — narrowed ignore rules so the S04 proof bundle is tracked.
- `.gsd/DECISIONS.md` — appended D027 for the shared verifier/fixture contract.
- `.gsd/milestones/M001/slices/S04/S04-PLAN.md` — marked T03 complete.
- `.gsd/STATE.md` — advanced active task/phase/next action to T04.
