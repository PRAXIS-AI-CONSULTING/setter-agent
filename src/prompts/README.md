# Setter Agent Prompt Packs

This directory contains the runtime prompt packs used by Setter's qualification flow.

## Canonical packaging contract

The live packaging boundary is documented in [`../../INDUSTRY_PROFILES.md`](../../INDUSTRY_PROFILES.md).
Use that file as the authoritative source for:

- the active wedge: `dental`, `med_spa`, `real_estate`
- the sanctioned primary stack: Meta + HubSpot + Calendly
- which wedges/providers are secondary or legacy/reference-only

## Active runtime wedge

These prompt packs are the first-class runtime choices for M001:

- `dental`
- `med_spa`
- `real_estate`

Each pack exports:

- `systemPrompt`
- `qualificationQuestions`
- `scoringLogic`
- `responseTemplates`

## Additional prompt packs in this repo

These remain available in code, but they are not the primary M001 package contract:

- `insurance`
- `home_services`
- `consulting`

Legacy/default packs still present for backward compatibility:

- `coaching`
- `agency`
- `high_ticket`

## Usage

```javascript
const prompts = require("./prompts");

const promptConfig = prompts.getPrompt(config.company.industry, config);
```

`listIndustries()` returns the prompt registry keys, and `getPrompt(...)` compiles the selected pack with the current company, booking, and language tokens.
