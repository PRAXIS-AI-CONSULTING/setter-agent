# Speed-to-Lead Agent - System Prompts

This directory contains GPT system prompt templates by industry.

## Usage

Load the appropriate prompt based on `client-config.json`:

```javascript
const prompts = require("./prompts");
const config = require("../config/client-config.json");

const systemPrompt = prompts.getPrompt(config.company.industry, config);
```

## Available Industries

- `dental` - Dental practices
- `real_estate` - Real estate agents/investors
- `insurance` - Insurance agencies
- `consulting` - Business coaches/consultants
- `home_services` - Contractors, HVAC, plumbers, solar
- `generic` - Fallback for any industry

## Customization

Each prompt template supports these variables:

- `{{company_name}}` - Client company name
- `{{agent_name}}` - AI agent persona name
- `{{language}}` - Response language
- `{{questions}}` - Qualification questions from config
- `{{scoring_criteria}}` - What makes a lead HOT/WARM/COLD
- `{{booking_link}}` - Calendar booking URL
