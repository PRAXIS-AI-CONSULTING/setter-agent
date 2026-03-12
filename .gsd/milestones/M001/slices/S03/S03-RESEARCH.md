# M001/S03 — Research

**Date:** 2026-03-11

## Active Requirement Focus

- **Primary owner:** `R004` — package Setter explicitly around `dental`, `med_spa`, and `real_estate` across prompts, config, and docs.
- **Primary owner:** `R006` — state secondary providers, legacy ingress, and non-priority wedges honestly instead of implying parity.
- **Supporting:** `R001` — S03 should leave S04 with a truthful packaged wedge and sanctioned assumptions for the real golden-path proof, but S04 still owns assembled Railway proof.
- **Depends on validated work:** `R002`, `R003`, and `R005` — S02 already shipped the operator pack and S01 already locked deploy/runtime truth, so S03 should reuse those surfaces instead of inventing a parallel contract.

## Summary

S03 is a truth-alignment slice, not a broad runtime rewrite. The strongest current asset is the S02 payload pack: `docs/internal/payloads/tenant-dental.json`, `tenant-med_spa.json`, and `tenant-real_estate.json` already define the intended active wedge and the sanctioned provider stack (`Meta + HubSpot + Calendly`). The biggest problem is that the runtime and docs do not fully honor that contract yet.

The most serious integrity gap is `med_spa`. The repo now ships a `tenant-med_spa.json` starter, but there is **no** `src/prompts/med_spa.js`, `src/prompts/index.js` does not register `med_spa`, and unknown industries silently fall back to `prompts.coaching`. That means a med spa tenant created through the sanctioned S02 path would currently run coaching-oriented qualification behavior. That is not a copy issue; it is a product-contract lie. S03 must fix that before any broader packaging work can be called honest.

The second gap is sales/support drift. `PRD-setter-agent.md`, `config/client-config.json`, `config/client-config.example.json`, `src/prompts/README.md`, and several code comments still frame Setter around coaches/agencies, GoHighLevel, Twilio, or generic high-ticket flows. `README.md` is better than the legacy files, but even it still mixes signals: the operator-pack section is narrow and honest, while the admin create example still shows Twilio and the tenant-held-values list flattens primary and secondary providers together. There is also no authoritative support-tier document or regression test that freezes the wedge story, which is why S02 could ship a med spa payload without a med spa prompt.

## Recommendation

Treat S03 as four tightly scoped moves:

1. **Start with a failing packaging contract test**
   - Add a focused regression spec that freezes the required S03 surfaces: prompt registry, prompt docs, wedge docs, config examples, and support-tier language.
   - Reuse the style of `tests/operational-onboarding-support-pack.test.js`: fail loudly on missing primary-wedge artifacts or on docs that imply parity for secondary providers.

2. **Fix runtime wedge truth before polishing copy**
   - Add `src/prompts/med_spa.js` using `/home/alonso/projects/speed-to-lead-agent/src/prompts/med_spa.js` as the baseline.
   - Update `src/prompts/index.js`, `src/prompts/README.md`, and prompt-oriented tests so `dental`, `med_spa`, and `real_estate` are real first-class runtime choices rather than payload-only labels.
   - Add targeted qualification/scoring coverage for the three active wedges so this cannot silently regress again.

3. **Create one authoritative support-tier surface**
   - Add a checked-in packaging doc such as `INDUSTRY_PROFILES.md` or an equivalent top-level contract that clearly labels:
     - **Primary wedge:** `dental`, `med_spa`, `real_estate`
     - **Primary stack:** Meta + HubSpot + Calendly
     - **Supported-but-secondary:** Twilio, Pipedrive, GoHighLevel, Cal.com, insurance, home services, consulting/coaching/agency/high_ticket
     - **Migration-only:** unscoped legacy webhook aliases
   - Route `README.md` and the internal docs to that same support-tier language so sales, ops, and future agents all read the same truth.

4. **Resolve the legacy sample/config story explicitly**
   - `config/client-config.json` and `config/client-config.example.json` are still coaching + GoHighLevel + Twilio examples, and the current runtime does not actually consume them in the multi-tenant path.
   - S03 should either rewrite them into an explicitly labeled local reference aligned to the active wedge or demote them as legacy/reference-only. Leaving them in the current ambiguous state will keep reintroducing the old Setter narrative.

Do **not** widen S03 into live Railway proof. The speed-to-lead repo used a heavier S03 that included live proof artifacts, but Setter’s roadmap gives that final assembled proof to S04. Borrow its packaging patterns, not its milestone boundary.

## Don't Hand-Roll

| Problem | Existing Solution | Why Use It |
|---------|------------------|------------|
| Active wedge payload truth | `docs/internal/payloads/tenant-dental.json`, `tenant-med_spa.json`, `tenant-real_estate.json` | These are already the sanctioned S02 operator assets and should stay the ground truth for the packaged wedge. |
| Med spa prompt baseline | `/home/alonso/projects/speed-to-lead-agent/src/prompts/med_spa.js` | The mirrored source repo already solved the missing prompt-pack problem; reuse the proven shape instead of inventing a new vertical from scratch. |
| Support-pack contract test pattern | `tests/operational-onboarding-support-pack.test.js` | This is the right precedent for freezing packaging truth in executable form instead of relying on doc review. |
| Honest provider/runtime boundaries | `src/services/tenant-services-factory.js` + `docs/internal-ops-runbook.md` + `docs/internal-troubleshooting-matrix.md` | These already show what the runtime actually supports and what the current internal path sanctions. |
| Historical wedge context | `PRD-setter-agent.md` | Keep it as history only. Do not let it remain the implied active contract for M001. |

## Existing Code and Patterns

- `src/prompts/index.js` — central prompt registry and the current silent fallback seam. Today it registers `coaching`, `agency`, `high_ticket`, `consulting`, `dental`, `real_estate`, `insurance`, and `home_services`, but not `med_spa`.
- `src/workflows/qualification-engine.js` — depends on `getPrompt(config.industry || config.company?.industry || "coaching")`; if `med_spa` is missing from the prompt registry, the runtime quietly degrades into the wrong wedge behavior.
- `src/scoring/engine.js` + `tests/scoring.test.js` — existing scoring seam and coverage. Good place to pin wedge-specific scoring behavior if `real_estate` needs stricter HOT handling.
- `docs/internal/payloads/*.json` — the cleanest current statement of the active wedge and provider stack. S03 should reuse them as source-of-truth inputs, not create a second independent wedge definition.
- `README.md` — partially aligned to M001, but still mixes signals: the operator pack is narrow while some examples and provider lists still read as broader parity.
- `config/client-config.json` and `config/client-config.example.json` — legacy coaching/GHL/Twilio samples. Useful only as reference for field shape today; dangerous if treated as the active package.
- `src/prompts/README.md` — still branded as “Speed-to-Lead Agent - System Prompts” and still omits `med_spa` from the available industries list.
- `src/index.js` — still has a `Speed-to-Lead Agent` top-of-file header comment; not functionally important, but another signal that product packaging drift remains in the codebase.
- `/home/alonso/projects/speed-to-lead-agent/.gsd/milestones/M001/slices/S03/S03-PLAN.md` and `tasks/T04-SUMMARY.md` — good prior art for how to separate primary wedge, secondary support, and migration-only surfaces in checked-in docs.

## Constraints

- S03 must **not** broaden parity. Requirement `R006` is about honest positioning, not deleting secondary-provider code or pretending every provider path is equally hardened.
- S04 still owns the final Railway production proof. S03 should package assumptions truthfully, not claim the milestone-level end-to-end proof early.
- Preserve S02’s operator contract and payload shapes, especially the current Calendly placeholders inside `config.booking`; that shape matches the live runtime today.
- Prompt/scoring changes should stay inside the existing seams (`src/prompts/*`, `src/workflows/qualification-engine.js`, `src/scoring/engine.js`) rather than branching runtime behavior per tenant elsewhere.
- The runtime currently defaults unknown industries to `coaching` and missing WhatsApp provider config to `360dialog`. If those defaults remain, the docs must be even more explicit about what is primary versus merely still supported in code.
- `PRD-setter-agent.md` is still valuable history, but it cannot keep reading like the active M001 contract.

## Common Pitfalls

- **Shipping docs-only packaging changes while `med_spa` still falls back to coaching** — that keeps the core lie intact.
- **Letting `config/client-config*.json` keep masquerading as the active sample** — local dev instructions currently point directly at a legacy coaching/GHL/Twilio example.
- **Overcorrecting by ripping out Twilio, Pipedrive, GoHighLevel, or Cal.com** — S03 should demote them honestly, not destabilize existing secondary paths without a milestone requirement.
- **Creating a second wedge definition outside the S02 payload pack** — that guarantees drift between prompts, docs, and operator assets.
- **Copying speed-to-lead’s S03 scope too literally** — Setter S03 should borrow the packaging pattern, but live-provider proof belongs to S04 here.

## Open Risks

- A `med_spa` tenant can currently be onboarded through the sanctioned S02 path but will not get med-spa-specific qualification behavior at runtime.
- `real_estate` exists as a prompt pack, but the current test surface does not freeze its packaging behavior or confirm it stays within the active wedge contract.
- Legacy samples and docs can keep reintroducing the old coaching/agency/GHL narrative unless S03 adds executable packaging checks.
- README/local-dev guidance still points operators toward files the multi-tenant runtime does not truly use (`config/client-config*.json`), which can muddy what is real versus historical.
- If S03 lacks one authoritative support-tier document, support and sales language will keep fragmenting across README, internal docs, and historical PRD text.

## Skills Discovered

| Technology | Skill | Status |
|------------|-------|--------|
| Node / Express runtime packaging | `backend-development` | installed |
| Railway | `railwayapp/railway-skills@service` | available via `npx skills add railwayapp/railway-skills@service` |
| WhatsApp | `gokapso/agent-skills@integrate-whatsapp` | available via `npx skills add gokapso/agent-skills@integrate-whatsapp` |
| HubSpot | `sickn33/antigravity-awesome-skills@hubspot-integration` | available via `npx skills add sickn33/antigravity-awesome-skills@hubspot-integration` |
| Calendly | `composiohq/awesome-claude-skills@calendly-automation` | available via `npx skills add composiohq/awesome-claude-skills@calendly-automation` |
| Twilio | `sickn33/antigravity-awesome-skills@twilio-communications` | available via `npx skills add sickn33/antigravity-awesome-skills@twilio-communications` |

## Sources

- Slice ownership, handoff expectations, and active requirement mapping — `.gsd/milestones/M001/M001-ROADMAP.md`, `.gsd/milestones/M001/M001-CONTEXT.md`, `.gsd/REQUIREMENTS.md`, `.gsd/DECISIONS.md`
- S01 and S02 forward intelligence — `.gsd/milestones/M001/slices/S01/S01-SUMMARY.md`, `.gsd/milestones/M001/slices/S02/S02-SUMMARY.md`
- Active prompt/runtime seams — `src/prompts/index.js`, `src/prompts/README.md`, `src/prompts/dental.js`, `src/prompts/real_estate.js`, `src/workflows/qualification-engine.js`, `src/scoring/engine.js`
- Current operator-pack source of truth — `docs/internal/payloads/tenant-golden-path.json`, `docs/internal/payloads/tenant-dental.json`, `docs/internal/payloads/tenant-med_spa.json`, `docs/internal/payloads/tenant-real_estate.json`, `docs/internal-ops-runbook.md`, `docs/internal-onboarding-checklist.md`, `docs/internal-troubleshooting-matrix.md`
- Packaging drift surfaces — `README.md`, `config/client-config.json`, `config/client-config.example.json`, `PRD-setter-agent.md`, `package.json`, `src/index.js`
- Provider/runtime truth seam — `src/services/tenant-services-factory.js`, `src/routes/admin.js`
- Existing test patterns — `tests/operational-onboarding-support-pack.test.js`, `tests/qualification-engine.test.js`, `tests/scoring.test.js`, `tests/e2e-full-flow.test.js`
- Prior-art packaging pattern to mirror selectively — `/home/alonso/projects/speed-to-lead-agent/src/prompts/med_spa.js`, `/home/alonso/projects/speed-to-lead-agent/.gsd/milestones/M001/slices/S03/S03-PLAN.md`, `/home/alonso/projects/speed-to-lead-agent/.gsd/milestones/M001/slices/S03/tasks/T04-SUMMARY.md`
