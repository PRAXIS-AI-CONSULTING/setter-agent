---
estimated_steps: 5
estimated_files: 5
---

# T03: Publish the authoritative support-tier package and demote legacy config surfaces

**Slice:** S03 — Priority vertical packaging
**Milestone:** M001

## Description

Create one authoritative packaging contract for the repo and route the public/reference surfaces through it. This task makes the commercial/support boundary hard to misread by clearly naming the primary wedge and stack, demoting secondary surfaces honestly, and removing ambiguity from the legacy local config samples and historical PRD.

## Steps

1. Add a top-level `INDUSTRY_PROFILES.md` that clearly labels the primary wedge (`dental`, `med_spa`, `real_estate`), the primary stack (Meta + HubSpot + Calendly), the supported-but-secondary providers/wedges, and the migration-only legacy ingress boundary.
2. Update `README.md` so the repo-level packaging story points to `INDUSTRY_PROFILES.md`, matches the S02 payload pack, and stops mixing active-wedge claims with broad provider parity language.
3. Rewrite or clearly label `config/client-config.json` and `config/client-config.example.json` as local reference-only artifacts so they no longer read like the active multi-tenant contract, while preserving any field-shape value they still provide.
4. Add a historical-context note to `PRD-setter-agent.md` so it remains useful background without masquerading as the live M001 sales/support contract.
5. Re-run the packaging and inherited operator-pack tests, then tighten any wording that still implies parity for deferred wedges or secondary providers.

## Must-Haves

- [ ] The repo has one authoritative support-tier document that future agents, sales, and ops can use as the packaging source of truth.
- [ ] Legacy config and PRD surfaces are either aligned to the active wedge or explicitly marked as historical/reference-only rather than active product truth.

## Verification

- `npm test -- --runInBand --runTestsByPath tests/priority-vertical-packaging.test.js tests/operational-onboarding-support-pack.test.js`
- The packaging contract passes while inherited S02 operator-pack checks still stay green.

## Observability Impact

- Signals added/changed: repo-level contract tests now fail when support-tier wording or legacy config positioning drifts.
- How a future agent inspects this: read `INDUSTRY_PROFILES.md` first, then re-run `tests/priority-vertical-packaging.test.js` for drift proof.
- Failure state exposed: whether drift lives in the public packaging docs, the legacy config samples, or the historical PRD boundary.

## Inputs

- `docs/internal/payloads/tenant-dental.json`, `tenant-med_spa.json`, `tenant-real_estate.json` — ground truth for the active wedge that docs must mirror.
- `README.md`, `config/client-config.json`, `config/client-config.example.json`, `PRD-setter-agent.md` — current packaging surfaces with mixed signals.
- `tests/priority-vertical-packaging.test.js` — contract that names the wording and artifact boundary to satisfy.
- `.gsd/milestones/M001/slices/S02/S02-SUMMARY.md` — reminder that the payload pack is already the canonical operator asset and should not be duplicated.

## Expected Output

- `INDUSTRY_PROFILES.md` — authoritative support-tier packaging contract.
- `README.md` — repo overview aligned to the same packaging boundary.
- `config/client-config.json` — no longer masquerades as the active package.
- `config/client-config.example.json` — explicit reference-only or aligned sample.
- `PRD-setter-agent.md` — clearly marked as historical context for M001.
