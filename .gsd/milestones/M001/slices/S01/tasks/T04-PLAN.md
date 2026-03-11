---
estimated_steps: 4
estimated_files: 7
---

# T04: Rewrite the Railway/env/deploy contract to match reality

**Slice:** S01 — Runtime truth and deploy surfaces
**Milestone:** M001

## Description

Make the checked-in deploy story honest. This task aligns Railway docs, env templates, rollback/support guidance, and production-surfaces language with the actual single-service runtime and the sanctioned smoke path.

## Steps

1. Rewrite the primary deployment/runbook guidance around Railway single-service truth, including required shared env, health/readiness expectations, smoke flow, and rollback/support steps.
2. Update `config/.env.example` so platform env covers only shared runtime requirements while tenant/provider secrets are clearly positioned as tenant-held config/secrets rather than deploy-wide env.
3. Fix or demote false surfaces in `railway.json`, `docker-compose.prod.yml`, and any broken package/doc references so the repo stops advertising missing production paths.
4. Run and tighten `scripts/verify-s01-runtime-truth.sh` until the checked-in deploy/env/docs/smoke contract passes without exceptions.

## Must-Haves

- [ ] Railway is the documented first-class deploy path, with honest rollback/support guidance and no references that require missing files or fake scripts.
- [ ] The env contract explicitly includes real shared runtime requirements and clearly separates tenant-specific provider credentials from platform configuration.

## Verification

- `bash scripts/verify-s01-runtime-truth.sh`
- Targeted manual review during execution: confirm README/runbook examples use `/admin/*` and `/webhook/:tenantSlug/form` rather than unscoped legacy paths.

## Observability Impact

- Signals added/changed: documentation now points operators to the health and admin diagnostics surfaces as the first inspection path.
- How a future agent inspects this: follow `README.md`, `docs/railway-runbook.md`, and the verifier to check whether deploy/runtime truth drifted.
- Failure state exposed: the verifier fails on missing env keys, broken script references, or docs that advertise unsupported deploy/smoke surfaces.

## Inputs

- `README.md`, `config/.env.example`, `railway.json`, `docker-compose.prod.yml` — current repo truth surfaces called out as drifting in S01 research.
- `scripts/verify-s01-runtime-truth.sh` — executable contract checker created in T01 and expanded as the docs/config solidify.
- Outputs from T02/T03 — the finalized diagnostics and sanctioned smoke contracts that the docs must describe.

## Expected Output

- `README.md` — Railway-first quickstart and truthful runtime/smoke guidance.
- `docs/railway-runbook.md` — operator-focused deployment, rollback, and support reference.
- `config/.env.example` / `railway.json` / `docker-compose.prod.yml` / `package.json` — aligned deploy and env surfaces with false paths removed or demoted.
- `scripts/verify-s01-runtime-truth.sh` — passing repo contract verifier for S01.
