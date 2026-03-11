# M001 / S01 — Research

**Date:** 2026-03-11

## Summary

S01 primarily **owns R003 (Railway deployment path is truthful and repeatable)** and **R005 (operators have failure visibility without code spelunking)**. It also materially supports **R001** by proving the real tenant-scoped ingress surface, **R002** by making the admin/runtime contract honest before S02 packages it, and **R006** by forcing the docs to stop implying equal hardening across every path.

The codebase already has the right brownfield seams. The real runtime boundary is `src/index.js`: tenant-scoped ingress at `/webhook/:tenantSlug/*`, same-process worker bootstrap, an admin mount at `/admin`, and a minimal `/health` check. Tenant lifecycle already exists in `src/routes/admin.js` and `src/services/tenant-service.js`, while `src/services/tenant-services-factory.js` assembles per-tenant messaging, CRM, booking, and worker services. The blocker is not missing architecture. The blocker is **contract drift** between code and the repo’s deploy/docs/smoke surfaces.

The biggest gaps are concrete and fixable. `README.md` is still Docker-first instead of Railway-first, `.env.example` omits required Supabase env while mixing platform env with tenant-specific provider secrets, `scripts/test-webhook.sh` targets the wrong unscoped routes and proves nothing beyond “request sent,” and `/health` is not truthful enough for production because it treats any resolved Supabase query as healthy without checking the returned `error`. The slice should harden truth surfaces, not invent new platforms.

## Recommendation

Take the slice in this order:

1. **Pin the real contract first.** Treat `/admin/*` plus `/webhook/:tenantSlug/*` as the only primary runtime surface. Treat unscoped webhook routes behind `LEGACY_TENANT_SLUG` as migration-only compatibility, not the product contract.
2. **Rewrite the env/deploy story around Railway and shared runtime env only.** The platform contract should include Node/Railway runtime settings, Redis, Supabase, OpenAI, admin auth, and worker intervals. Tenant-specific provider credentials belong in tenant `secrets` / `config`, not in the platform env template as if every deploy shares one customer.
3. **Make health/readiness truthful enough for operators.** `/health` needs to check actual dependency results, not just whether the Supabase call resolved. It should expose enough structured readiness to localize failures without logs, especially for Redis, Supabase, and the single-service worker model.
4. **Narrow smoke to one honest sanctioned path before broadening.** Today the cleanest truthful ingress proof is `form` on `POST /webhook/:tenantSlug/form`, because the existing smoke helper does not generate valid signatures for WhatsApp, Twilio, Facebook, Calendly, or Cal.com under secure defaults. S01 should explicitly state that instead of pretending every source is equally smokeable.
5. **Use the existing admin/runtime seams for proof.** Do not build a second onboarding path. The proof flow should create a tenant through `/admin/tenants`, hit the sanctioned tenant-scoped webhook, and assert health/diagnostic output from the same runtime.

## Don't Hand-Roll

| Problem | Existing Solution | Why Use It |
|---------|------------------|------------|
| Tenant-scoped ingress and runtime assembly | `src/index.js` + `src/services/tenant-services-factory.js` | The real production entrypoint already exists. S01 should prove it, not bypass it with demo-only helpers. |
| Tenant lifecycle and cache invalidation boundary | `src/routes/admin.js` + `src/services/tenant-service.js` | This is already the internal operator seam. Reusing it keeps S02 aligned with the runtime instead of splitting truth across config files and API calls. |
| Railway deployment surface | `railway.json` | Railway is already declared as a first-class deploy target, but the docs around it are missing. Clarify the contract instead of adding more deployment abstractions. |
| Worker startup model | `bootstrapActiveTenantWorkers()` + `startWorkerBootstrapLoop()` in `src/index.js` | Same-process workers are already the chosen early-production model. The slice should document and observe that truth, not hide it. |

## Existing Code and Patterns

- `src/index.js` — the real runtime contract. It mounts `/admin`, exposes `/health`, resolves tenants for `/webhook/:tenantSlug/*`, bootstraps same-process worker loops, and exposes migration-only legacy webhook aliases behind `LEGACY_TENANT_SLUG`.
- `src/routes/admin.js` — existing operator API for tenant create/list/get/update/deactivate and archive-oriented stats surfaces. This is the right seam for S01/S02, but it currently exposes no tenant-safe runtime diagnostics route.
- `src/services/tenant-service.js` — tenant registry/cache boundary. Important because runtime truth depends on cache coherence when slugs or status change.
- `src/services/tenant-services-factory.js` — current per-tenant dependency assembly for WhatsApp/Twilio, HubSpot/Pipedrive/GoHighLevel, booking, reminders, nurture, no-show, and alerts. It also shows that many provider credentials are tenant-specific, not global deploy env.
- `src/lib/supabase.js` — proves `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are required runtime env. These are currently missing from `config/.env.example`, which makes the published env contract false.
- `scripts/test-webhook.sh` — current smoke helper is misleading: wrong product name, wrong route shape, no tenant slug, no assertions, and no realistic secure-default coverage beyond shared-secret assumptions.
- `README.md` — the highest-value truth surface to rewrite. It currently documents Docker-first startup, invalid admin examples, and unscoped smoke paths that do not match the runtime.
- `railway.json` — minimal but usable Railway config (`npm start`, `/health`). Good foundation, but it is not backed by matching docs, rollback guidance, or env truth yet.
- `docker-compose.prod.yml` — claims a production path via `config/.env.production`, but that file does not exist. This is a deploy-surface lie until either the file/process exists or the docs stop pointing to it.
- `package.json` — exposes `deploy` and `test:e2e` scripts that point to missing files (`scripts/deploy.sh`, `jest.e2e.config.js`). That is another proof surface drift worth fixing or deleting.

## Constraints

- `src/lib/supabase.js` requires `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, so any truthful deployment contract must include them explicitly.
- The runtime is currently **single-process / single-service**. Worker loops start inside the web process via `startWorkerBootstrapLoop()` and are reconciled on an interval. S01 must describe that honestly for Railway.
- Tenant resolution rejects anything not `status === "active"`, so admin lifecycle, cache freshness, and ingress truth are tightly coupled.
- `config/.env.example` currently mixes deploy-wide env with tenant-scoped provider secrets. That contract needs separation before internal ops can trust it.
- The current health check is too shallow: Redis is checked via ping, but Supabase health is false-positive prone because the handler ignores the returned `.error` field from the query response.
- The current manual smoke helper is not secure-default truthful for most advertised sources because it does not generate provider signatures.

## Common Pitfalls

- **Assuming README examples are executable.** The documented tenant-create example posts `config: {}` and `secrets: {}`, but `src/routes/admin.js` validates `config.company.name` and at least one messaging provider when `config` is present. As written, the example should 400.
- **Assuming `/health` is enough for real readiness today.** It only returns `redis`, `supabase`, and `uptime`, and the Supabase branch marks success without checking query errors. Operators can get a false green.
- **Assuming the smoke helper proves the tenant-scoped runtime.** `scripts/test-webhook.sh` posts to `/webhook/form`, `/webhook/twilio`, etc. without `:tenantSlug`, so it only works if migration-only legacy aliasing is enabled.
- **Assuming Docker production artifacts are truthful.** `docker-compose.prod.yml` references `config/.env.production`, which is missing.
- **Assuming package scripts are safe evidence.** `npm run deploy` and `npm run test:e2e` currently point to missing files, so they cannot be part of an honest operator contract.
- **Assuming admin stats are operator diagnostics.** The admin routes expose archive counts and queue counts, but nothing about worker bootstrap health, dependency readiness, or recent runtime failures.

## Open Risks

- **Health/readiness can mislead Railway and operators.** Until `/health` inspects actual dependency failures and exposes structured reasons, restart and smoke guidance will be built on sand.
- **Same-process workers remain mostly invisible.** `reminder-engine`, `nurture-engine`, and `noshow-handler` poll on timers but expose no last-run / last-error / active state surface, which weakens R005.
- **Legacy route support can keep the repo lying.** Because `LEGACY_TENANT_SLUG` can make unscoped routes appear to work, docs and scripts may accidentally keep validating the wrong contract.
- **Broad provider copy still implies equal hardening.** The runtime supports many combinations, but S01 needs to bound the honest supported proof path before S03 handles packaging language globally.
- **Railway-first is only declared, not operationalized.** `railway.json` exists, but the repo still lacks a checked-in Railway-first runbook, rollback guidance, and honest env contract.

## Skills Discovered

| Technology | Skill | Status |
|------------|-------|--------|
| Node.js / Express backend | `backend-development` | Installed |
| Railway | `railwayapp/railway-skills@service` | Available — `npx skills add railwayapp/railway-skills@service` |
| Railway docs | `railwayapp/railway-skills@railway-docs` | Available — `npx skills add railwayapp/railway-skills@railway-docs` |
| Supabase | `supabase/agent-skills@supabase-postgres-best-practices` | Available — `npx skills add supabase/agent-skills@supabase-postgres-best-practices` |
| HubSpot | `sickn33/antigravity-awesome-skills@hubspot-integration` | Available — `npx skills add sickn33/antigravity-awesome-skills@hubspot-integration` |
| Calendly | `composiohq/awesome-claude-skills@calendly-automation` | Available — `npx skills add composiohq/awesome-claude-skills@calendly-automation` |

## Sources

- Runtime entrypoint, health, webhook contract, worker bootstrap, and legacy-route behavior — `src/index.js`
- Operator lifecycle and validation rules — `src/routes/admin.js`
- Tenant cache / status semantics — `src/services/tenant-service.js`
- Tenant-specific dependency assembly and provider-secret boundaries — `src/services/tenant-services-factory.js`
- Required Supabase env contract — `src/lib/supabase.js`
- Current public deployment/runtime docs — `README.md`
- Published env template — `config/.env.example`
- Railway deployment declaration — `railway.json`
- Claimed production Docker path — `docker-compose.prod.yml`
- Exposed npm script surfaces — `package.json`
- Current manual smoke helper — `scripts/test-webhook.sh`
- Skill discovery commands run — `npx skills find "railway"`, `npx skills find "supabase"`, `npx skills find "hubspot"`, `npx skills find "calendly"`
