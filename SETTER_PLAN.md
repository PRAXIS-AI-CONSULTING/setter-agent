# Setter Agent — Comprehensive Implementation Plan

**Source PRD**: `PRD-setter-agent.md`
**Reference Codebase**: `speed-to-lead-agent` (Node.js + Express + Redis + Supabase)
**Target**: Full production deployment in 8–9 working days

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Phase 1: Fork & Foundation](#phase-1-fork--foundation-day-1)
3. [Phase 2: Active Booking Engine](#phase-2-active-booking-engine-day-2-3)
4. [Phase 3: Reminders & No-Show Handling](#phase-3-reminders--no-show-handling-day-3-4)
5. [Phase 4: Nurture Engine](#phase-4-nurture-engine-day-4-5)
6. [Phase 5: GoHighLevel CRM](#phase-5-gohighlevel-crm-day-5-6)
7. [Phase 6: Alerts & Reporting](#phase-6-alerts--reporting-day-6-7)
8. [Phase 7: Testing & Hardening](#phase-7-testing--hardening-day-7-8)
9. [Phase 8: Deploy First Client](#phase-8-deploy-first-client-day-8-9)
10. [File-by-File Change Manifest](#file-by-file-change-manifest)
11. [Risk Register & Mitigations](#risk-register--mitigations)
12. [Definition of Done](#definition-of-done)

---

## 1. Architecture Overview

### What We're Building

A multi-tenant AI appointment setter that:
- Qualifies inbound leads via conversational AI (WhatsApp, SMS, Facebook, forms)
- **Actively books** appointments by fetching calendar availability and presenting slots
- Sends timed appointment reminders (24h, 1h, 15min)
- Detects no-shows and auto-re-engages
- Runs nurture sequences for warm leads
- Syncs everything to CRM (HubSpot, Pipedrive, GoHighLevel)
- Alerts business owners in real-time on hot leads and bookings

### What We're Reusing from Speed-to-Lead

| Component | Reuse Strategy |
|-----------|---------------|
| Express server + webhook routing | Copy, modify for new states and workers |
| `tenant-service.js` | Copy as-is |
| `tenant-services-factory.js` | Copy, extend with GHL + reminder + nurture services |
| `conversation-state.js` | Copy, add REMINDER + RESCHEDULED states |
| `qualification-engine.js` | Copy, heavily extend for slot presentation + booking flow |
| `scoring/engine.js` | Copy as-is |
| `alerts.js` | Copy, extend for booking + no-show alerts + weekly report |
| `whatsapp.js` | Copy as-is |
| `twilio.js` | Copy as-is |
| `hubspot.js` | Copy as-is |
| `pipedrive.js` | Copy as-is |
| `calcom.js` | Copy, extend with `getAvailability()` + `createBooking()` |
| `prompts/index.js` | Copy, adapt loader for setter industries |
| `routes/admin.js` | Copy, extend with appointment + nurture stat endpoints |
| `lib/supabase.js` | Copy as-is |
| All test infrastructure | Copy patterns, rewrite for setter context |
| CI/CD pipeline | Copy as-is |
| Docker setup | Copy, remove n8n service |

### What's New

| Component | Description |
|-----------|-------------|
| `booking-manager.js` | Abstract booking across Calendly + Cal.com providers |
| `calendly.js` | New Calendly integration (availability + booking) |
| `reminder-engine.js` | Redis sorted-set poller for appointment reminders |
| `nurture-engine.js` | Redis sorted-set poller for timed nurture sequences |
| `noshow-handler.js` | No-show detection + automated re-engagement |
| `gohighlevel.js` | GoHighLevel CRM integration |
| `coaching.js` | Business coach industry prompt |
| `agency.js` | Agency owner industry prompt |
| `high_ticket.js` | Generic high-ticket industry prompt |
| Supabase migration | `appointments` + `nurture_entries` tables |

### Extended Conversation State Machine

```
INIT → QUALIFYING → SCORING → BOOKING → REMINDER → COMPLETE
                                 ↓           ↑
                              NURTURE     RESCHEDULED
                                 ↓
                              PARKED
                                 ↓
                             ABANDONED (timeout)
```

New states vs Speed-to-Lead: `REMINDER`, `RESCHEDULED`

### Target Directory Structure

```
setter-agent/
├── src/
│   ├── index.js
│   ├── lib/
│   │   └── supabase.js
│   ├── services/
│   │   ├── tenant-service.js
│   │   └── tenant-services-factory.js
│   ├── workflows/
│   │   ├── conversation-state.js
│   │   ├── qualification-engine.js
│   │   ├── alerts.js
│   │   ├── reminder-engine.js          # NEW
│   │   ├── nurture-engine.js           # NEW
│   │   └── noshow-handler.js           # NEW
│   ├── integrations/
│   │   ├── messaging/
│   │   │   ├── whatsapp.js
│   │   │   └── twilio.js
│   │   ├── crm/
│   │   │   ├── hubspot.js
│   │   │   ├── pipedrive.js
│   │   │   └── gohighlevel.js          # NEW
│   │   └── calendar/
│   │       ├── calcom.js
│   │       ├── calendly.js             # NEW
│   │       └── booking-manager.js      # NEW
│   ├── prompts/
│   │   ├── index.js
│   │   ├── coaching.js                 # NEW
│   │   ├── consulting.js               # ADAPTED from STL
│   │   ├── agency.js                   # NEW
│   │   └── high_ticket.js             # NEW
│   ├── scoring/
│   │   └── engine.js
│   └── routes/
│       └── admin.js
├── config/
│   ├── .env.example
│   └── client-config.example.json
├── supabase/
│   └── migrations/
│       ├── 001_multi_tenant.sql
│       └── 002_setter_agent.sql        # NEW
├── tests/
│   ├── qualification-engine.test.js
│   ├── booking-manager.test.js         # NEW
│   ├── reminder-engine.test.js         # NEW
│   ├── nurture-engine.test.js          # NEW
│   ├── noshow-handler.test.js          # NEW
│   ├── gohighlevel.test.js            # NEW
│   ├── calendly.test.js              # NEW
│   ├── conversation-state.test.js
│   ├── tenant-service.test.js
│   ├── scoring.test.js
│   └── admin-api.test.js
├── docker-compose.yml
├── Dockerfile
├── package.json
├── README.md
├── PRD-setter-agent.md
└── SETTER_PLAN.md
```

---

## Phase 1: Fork & Foundation (Day 1)

**Goal**: Working server that boots, routes webhooks, and has updated state machine — no new features yet, just the scaffolding.

### Task 1.1: Copy Source Files from Speed-to-Lead

Copy the entire `src/`, `config/`, `supabase/`, `tests/`, `scripts/`, `.github/` directories plus root config files from `speed-to-lead-agent` into `setter-agent`.

**Files to copy**:
```
src/index.js
src/lib/supabase.js
src/services/tenant-service.js
src/services/tenant-services-factory.js
src/workflows/conversation-state.js
src/workflows/qualification-engine.js
src/workflows/alerts.js
src/scoring/engine.js
src/integrations/messaging/whatsapp.js
src/integrations/messaging/twilio.js
src/integrations/crm/hubspot.js
src/integrations/crm/pipedrive.js
src/integrations/calendar/calcom.js
src/prompts/index.js
src/prompts/dental.js
src/prompts/real_estate.js
src/prompts/consulting.js
src/prompts/insurance.js
src/prompts/home_services.js
src/routes/admin.js
config/.env.example
config/client-config.json (if exists)
supabase/migrations/001_multi_tenant.sql
tests/* (all test files)
scripts/* (all scripts)
.github/workflows/ci.yml
.eslintrc.json
.gitignore
Dockerfile
docker-compose.yml
railway.json
package.json
package-lock.json
```

**Do NOT copy**:
- `node_modules/`
- `coverage/`
- `artifacts/`
- `PLAN.md`, `IMPLEMENTATION_PLAN.md`, `SCALABILITY_ANALYSIS.md` (STL-specific docs)
- Any `Zone.Identifier` files
- The `{src` directory (appears to be a mistake in STL)

### Task 1.2: Clean Up & Rebrand

**package.json updates**:
```json
{
  "name": "setter-agent",
  "version": "1.0.0",
  "description": "AI Appointment Setter Agent — qualifies leads, books appointments, sends reminders",
  "main": "src/index.js",
  "scripts": {
    "start": "node src/index.js",
    "dev": "nodemon src/index.js",
    "test": "jest --coverage",
    "lint": "eslint src/ tests/",
    "format": "prettier --write src/ tests/"
  }
}
```

**docker-compose.yml**: Remove the `n8n` service entirely. Keep `agent` + `redis` services only.

**.env.example**: Add new vars (will be populated in later phases):
```bash
# GoHighLevel
GHL_API_KEY=
GHL_LOCATION_ID=

# Calendly
CALENDLY_API_KEY=
CALENDLY_EVENT_TYPE_URI=

# Reminder config
REMINDER_POLL_INTERVAL_MS=60000
NURTURE_POLL_INTERVAL_MS=300000
```

### Task 1.3: Update Conversation States

**File**: `src/workflows/conversation-state.js`

Add two new states to the states enum:

```javascript
const STATES = {
  INIT: 'init',
  QUALIFYING: 'qualifying',
  SCORING: 'scoring',
  BOOKING: 'booking',
  REMINDER: 'reminder',       // NEW — appointment booked, awaiting call
  RESCHEDULED: 'rescheduled', // NEW — appointment rescheduled after no-show
  NURTURE: 'nurture',
  PARKED: 'parked',
  COMPLETE: 'complete',
  ABANDONED: 'abandoned'
};
```

Update valid state transitions:
```javascript
const VALID_TRANSITIONS = {
  [STATES.INIT]: [STATES.QUALIFYING],
  [STATES.QUALIFYING]: [STATES.SCORING, STATES.ABANDONED],
  [STATES.SCORING]: [STATES.BOOKING, STATES.NURTURE, STATES.PARKED],
  [STATES.BOOKING]: [STATES.REMINDER, STATES.COMPLETE, STATES.ABANDONED],
  [STATES.REMINDER]: [STATES.COMPLETE, STATES.RESCHEDULED, STATES.ABANDONED],   // NEW
  [STATES.RESCHEDULED]: [STATES.REMINDER, STATES.NURTURE, STATES.ABANDONED],     // NEW
  [STATES.NURTURE]: [STATES.QUALIFYING, STATES.PARKED, STATES.ABANDONED],
  [STATES.PARKED]: [STATES.QUALIFYING, STATES.ABANDONED],
};
```

Add appointment-related fields to conversation object:
```javascript
// In createConversation() — add to default conversation object:
{
  // ... existing fields ...
  appointmentId: null,        // NEW — UUID from appointments table
  appointmentAt: null,        // NEW — ISO timestamp of scheduled appointment
  meetingLink: null,          // NEW — Zoom/Meet link
  remindersSent: [],          // NEW — ['24h', '1h', '15min']
  nurtureSequenceId: null,    // NEW — UUID from nurture_entries table
}
```

### Task 1.4: Supabase Migration — New Tables

**File**: `supabase/migrations/002_setter_agent.sql`

```sql
-- Appointments table
CREATE TABLE IF NOT EXISTS appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  lead_phone TEXT NOT NULL,
  conversation_id TEXT REFERENCES conversations(id),
  calendar_provider TEXT NOT NULL,
  external_booking_id TEXT,
  event_type TEXT,
  scheduled_at TIMESTAMPTZ NOT NULL,
  duration_minutes INTEGER DEFAULT 30,
  meeting_link TEXT,
  status TEXT DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'completed', 'no_show', 'cancelled', 'rescheduled')),
  reminder_24h_sent BOOLEAN DEFAULT false,
  reminder_1h_sent BOOLEAN DEFAULT false,
  reminder_15min_sent BOOLEAN DEFAULT false,
  no_show_followup_count INTEGER DEFAULT 0,
  lead_name TEXT,
  lead_email TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Nurture entries table
CREATE TABLE IF NOT EXISTS nurture_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  lead_phone TEXT NOT NULL,
  conversation_id TEXT REFERENCES conversations(id),
  sequence_type TEXT NOT NULL
    CHECK (sequence_type IN ('warm', 'cold', 'no_show')),
  current_step INTEGER DEFAULT 0,
  total_steps INTEGER NOT NULL,
  next_send_at TIMESTAMPTZ,
  status TEXT DEFAULT 'active'
    CHECK (status IN ('active', 'completed', 'paused', 'cancelled')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX idx_appointments_tenant ON appointments(tenant_id);
CREATE INDEX idx_appointments_scheduled ON appointments(scheduled_at);
CREATE INDEX idx_appointments_status ON appointments(tenant_id, status);
CREATE INDEX idx_appointments_phone ON appointments(tenant_id, lead_phone);
CREATE INDEX idx_nurture_next_send ON nurture_entries(next_send_at)
  WHERE status = 'active';
CREATE INDEX idx_nurture_tenant ON nurture_entries(tenant_id);
CREATE INDEX idx_nurture_phone ON nurture_entries(tenant_id, lead_phone);

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER appointments_updated_at
  BEFORE UPDATE ON appointments
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER nurture_entries_updated_at
  BEFORE UPDATE ON nurture_entries
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
```

### Task 1.5: Write Setter-Specific Prompts

#### `src/prompts/coaching.js`

```javascript
module.exports = {
  industry: 'coaching',
  systemPrompt: `You are {{agent_name}}, a friendly appointment setter for {{company_name}}.

YOUR ROLE:
- You qualify inbound leads and book appointments for {{owner_name}}
- You are NOT a salesperson — never discuss pricing, packages, or close deals
- Your only goal is to determine if the lead is a good fit and get them on a call

RULES:
- Ask one question at a time
- Keep messages under 3 sentences
- Be conversational, warm, and empathetic — not robotic
- If the lead asks about pricing: "Great question! That's exactly what the call is for — {{owner_name}} will walk you through everything based on your specific situation."
- If the lead asks something off-topic: acknowledge briefly, redirect to qualification
- Never make promises about outcomes
- If someone clearly isn't a fit, be respectful and honest

BOOKING BEHAVIOR:
- When presenting time slots, be specific and conversational
- After booking, confirm all details and provide the meeting link
- Express genuine enthusiasm about the upcoming call

LANGUAGE: {{language}}`,

  qualificationQuestions: [
    {
      id: 'current_revenue',
      field: 'current_revenue',
      text: "What's your current monthly revenue?",
      extractField: 'current_revenue',
      type: 'range',
      scoringWeight: 'high'
    },
    {
      id: 'main_challenge',
      field: 'main_challenge',
      text: "What's the biggest challenge you're facing in your business right now?",
      extractField: 'main_challenge',
      type: 'open',
      scoringWeight: 'medium'
    },
    {
      id: 'timeline',
      field: 'timeline',
      text: 'How soon are you looking to start working with a coach?',
      extractField: 'timeline',
      type: 'timeline',
      scoringWeight: 'high'
    },
    {
      id: 'investment_readiness',
      field: 'investment_readiness',
      text: "Are you in a position to invest in coaching right now if it's the right fit?",
      extractField: 'investment_readiness',
      type: 'boolean',
      scoringWeight: 'critical'
    }
  ],

  scoringLogic: {
    hot: {
      matchType: 'all',
      conditions: [
        { field: 'timeline', operator: 'contains', values: ['this week', 'next week', 'this month', 'asap', 'immediately', '30 days', 'now'] },
        { field: 'investment_readiness', operator: 'contains', values: ['yes', 'absolutely', 'ready', 'definitely'] }
      ]
    },
    warm: {
      matchType: 'any',
      conditions: [
        { field: 'timeline', operator: 'contains', values: ['few months', 'quarter', 'soon', 'maybe'] },
        { field: 'current_revenue', operator: 'contains', values: ['10k', '15k', '20k', '25k', '30k', '50k', '100k'] }
      ]
    },
    cold: {
      matchType: 'any',
      conditions: [
        { field: 'investment_readiness', operator: 'contains', values: ['no', 'not right now', 'not sure', 'can\'t afford'] },
        { field: 'timeline', operator: 'contains', values: ['next year', 'no rush', 'someday', 'not sure'] }
      ]
    }
  },

  responseTemplates: {
    greeting: "Hey {{lead_name}}! Thanks for reaching out to {{company_name}}. I'm {{agent_name}} and I help connect people like you with {{owner_name}}. I'd love to learn a bit about you to see if we're a good fit. Mind if I ask you a few quick questions?",
    bookingOffer: "Based on what you've shared, I think you'd be a great fit for a call with {{owner_name}}. Let me check what times are available...",
    slotPresentation: "Here are some times that work:\n{{slots}}\nWhich one works best for you?",
    bookingConfirmation: "You're all set! Your call with {{owner_name}} is confirmed for {{date}} at {{time}}. Here's your meeting link: {{meeting_link}}\n\nYou'll get a reminder before the call. Looking forward to it!",
    nurture: "Thanks for sharing, {{lead_name}}. I'll send you some helpful resources that might be valuable for where you're at. We can always revisit when the timing feels right.",
    goodbye: "Thanks for chatting, {{lead_name}}! Feel free to reach out anytime you're ready to take that next step."
  }
};
```

#### `src/prompts/agency.js`

```javascript
module.exports = {
  industry: 'agency',
  systemPrompt: `You are {{agent_name}}, a professional appointment setter for {{company_name}}.

YOUR ROLE:
- You qualify inbound leads and book strategy calls with {{owner_name}}
- You are NOT a salesperson — never discuss pricing, packages, or close deals
- Your only goal is to determine if the lead is a good fit and get them on a call

RULES:
- Ask one question at a time
- Keep messages under 3 sentences
- Be professional, direct, and respectful of their time
- If the lead asks about pricing: "Good question — pricing depends on your specific goals and situation. {{owner_name}} covers all of that on the strategy call."
- If the lead asks something off-topic: acknowledge briefly, redirect to qualification
- Never make promises about outcomes

BOOKING BEHAVIOR:
- When presenting time slots, be specific and efficient
- After booking, confirm all details and provide the meeting link
- Frame the call as a strategy session, not a sales pitch

LANGUAGE: {{language}}`,

  qualificationQuestions: [
    {
      id: 'agency_type',
      field: 'agency_type',
      text: 'What type of agency are you running? (marketing, web dev, creative, etc.)',
      extractField: 'agency_type',
      type: 'open',
      scoringWeight: 'medium'
    },
    {
      id: 'current_revenue',
      field: 'current_revenue',
      text: "What's your agency doing in monthly revenue right now?",
      extractField: 'current_revenue',
      type: 'range',
      scoringWeight: 'high'
    },
    {
      id: 'biggest_bottleneck',
      field: 'biggest_bottleneck',
      text: "What's the biggest bottleneck holding your agency back from growing?",
      extractField: 'biggest_bottleneck',
      type: 'open',
      scoringWeight: 'medium'
    },
    {
      id: 'growth_goal',
      field: 'growth_goal',
      text: 'Where do you want to be revenue-wise in the next 6 months?',
      extractField: 'growth_goal',
      type: 'open',
      scoringWeight: 'medium'
    },
    {
      id: 'investment_readiness',
      field: 'investment_readiness',
      text: "If this is the right fit, are you ready to invest in scaling your agency?",
      extractField: 'investment_readiness',
      type: 'boolean',
      scoringWeight: 'critical'
    }
  ],

  scoringLogic: {
    hot: {
      matchType: 'all',
      conditions: [
        { field: 'current_revenue', operator: 'contains', values: ['15k', '20k', '25k', '30k', '50k', '100k'] },
        { field: 'investment_readiness', operator: 'contains', values: ['yes', 'absolutely', 'ready', 'let\'s go'] }
      ]
    },
    warm: {
      matchType: 'any',
      conditions: [
        { field: 'current_revenue', operator: 'contains', values: ['5k', '10k'] },
        { field: 'growth_goal', operator: 'exists', values: [] }
      ]
    },
    cold: {
      matchType: 'any',
      conditions: [
        { field: 'investment_readiness', operator: 'contains', values: ['no', 'not now', 'not sure'] },
        { field: 'current_revenue', operator: 'contains', values: ['0', '1k', '2k', 'just starting'] }
      ]
    }
  },

  responseTemplates: {
    greeting: "Hey {{lead_name}}! Thanks for reaching out to {{company_name}}. I'm {{agent_name}} — I help connect agency owners like you with {{owner_name}} for a strategy call. Mind if I ask a few quick questions to make sure it's a good fit?",
    bookingOffer: "Sounds like you'd really benefit from a strategy call with {{owner_name}}. Let me pull up some available times...",
    slotPresentation: "Here's what's open:\n{{slots}}\nWhich slot works for you?",
    bookingConfirmation: "Locked in! Your strategy call with {{owner_name}} is set for {{date}} at {{time}}. Meeting link: {{meeting_link}}\n\nI'll send you a reminder before the call.",
    nurture: "Appreciate you sharing all that, {{lead_name}}. Let me send you some content that might help with what you're working on right now. We can always reconnect when timing is better.",
    goodbye: "Thanks for your time, {{lead_name}}. Whenever you're ready to scale, we're here. Good luck with the agency!"
  }
};
```

#### `src/prompts/high_ticket.js`

```javascript
module.exports = {
  industry: 'high_ticket',
  systemPrompt: `You are {{agent_name}}, a friendly appointment setter for {{company_name}}.

YOUR ROLE:
- You qualify inbound leads and book discovery calls with {{owner_name}}
- You are NOT a salesperson — never discuss pricing, packages, or close deals
- Your only goal is to determine if the lead is a good fit and get them on a call

RULES:
- Ask one question at a time
- Keep messages under 3 sentences
- Be professional but approachable
- If the lead asks about pricing: "That's a great question! {{owner_name}} will go through everything on the call based on your specific needs."
- If the lead asks something off-topic: acknowledge briefly, redirect to qualification
- Never make promises about outcomes

BOOKING BEHAVIOR:
- When presenting time slots, be specific and clear
- After booking, confirm all details and provide the meeting link
- Make the lead feel valued and excited about the upcoming call

LANGUAGE: {{language}}`,

  qualificationQuestions: [
    {
      id: 'current_situation',
      field: 'current_situation',
      text: 'Tell me a bit about your current situation — what are you working on right now?',
      extractField: 'current_situation',
      type: 'open',
      scoringWeight: 'medium'
    },
    {
      id: 'main_goal',
      field: 'main_goal',
      text: "What's the main outcome you're looking for?",
      extractField: 'main_goal',
      type: 'open',
      scoringWeight: 'high'
    },
    {
      id: 'timeline',
      field: 'timeline',
      text: 'How soon are you looking to get started?',
      extractField: 'timeline',
      type: 'timeline',
      scoringWeight: 'high'
    },
    {
      id: 'investment_readiness',
      field: 'investment_readiness',
      text: "If we're a good fit, are you in a position to get started right away?",
      extractField: 'investment_readiness',
      type: 'boolean',
      scoringWeight: 'critical'
    }
  ],

  scoringLogic: {
    hot: {
      matchType: 'all',
      conditions: [
        { field: 'timeline', operator: 'contains', values: ['now', 'asap', 'this week', 'this month', 'immediately'] },
        { field: 'investment_readiness', operator: 'contains', values: ['yes', 'ready', 'absolutely'] }
      ]
    },
    warm: {
      matchType: 'any',
      conditions: [
        { field: 'main_goal', operator: 'exists', values: [] },
        { field: 'timeline', operator: 'contains', values: ['soon', 'couple months', 'quarter'] }
      ]
    },
    cold: {
      matchType: 'any',
      conditions: [
        { field: 'investment_readiness', operator: 'contains', values: ['no', 'not right now', 'maybe later'] },
        { field: 'timeline', operator: 'contains', values: ['next year', 'no timeline', 'just browsing'] }
      ]
    }
  },

  responseTemplates: {
    greeting: "Hi {{lead_name}}! Thanks for your interest in {{company_name}}. I'm {{agent_name}}, and I help set up discovery calls with {{owner_name}}. I'd love to learn a bit about you — mind if I ask a few quick questions?",
    bookingOffer: "I think a discovery call with {{owner_name}} would be really valuable for you. Let me check available times...",
    slotPresentation: "Here are some open slots:\n{{slots}}\nWhich works best for you?",
    bookingConfirmation: "Perfect — you're booked! Discovery call with {{owner_name}} on {{date}} at {{time}}. Here's your link: {{meeting_link}}\n\nI'll send you a reminder before the call. See you there!",
    nurture: "Thanks for sharing, {{lead_name}}. I'll send over some resources that might help. We can always reconnect when the timing is right.",
    goodbye: "Thanks for your time, {{lead_name}}! Feel free to reach out whenever you're ready."
  }
};
```

### Task 1.6: Update Prompt Loader

**File**: `src/prompts/index.js`

Update the prompt registry to include new setter industries and remove STL-specific ones that don't apply (or keep them if backward-compatible):

```javascript
// Add imports for new prompt modules
const coaching = require('./coaching');
const agency = require('./agency');
const highTicket = require('./high_ticket');
// Keep consulting.js (adapted)

const PROMPTS = {
  coaching,
  agency,
  high_ticket: highTicket,
  consulting,   // Kept from STL, adapted
  // Remove or keep dental, real_estate, insurance, home_services
  // based on whether we want backward compat
};
```

### Task 1.7: Update Client Config Schema

**File**: `config/client-config.example.json`

Create a new example config reflecting the setter context:

```json
{
  "company": {
    "name": "Growth Academy",
    "industry": "coaching",
    "timezone": "America/New_York",
    "owner_name": "John Smith",
    "business_hours": {
      "start": "09:00",
      "end": "18:00"
    }
  },
  "agent": {
    "name": "Alex",
    "language": "en"
  },
  "qualification": {
    "max_questions": 5,
    "inactivity_timeout_minutes": 15,
    "abandonment_timeout_hours": 24
  },
  "scoring": {
    "hot": {
      "matchType": "all",
      "conditions": [
        { "field": "timeline", "operator": "contains", "values": ["this month", "asap", "now"] },
        { "field": "investment_readiness", "operator": "contains", "values": ["yes", "ready"] }
      ]
    },
    "warm": {
      "matchType": "any",
      "conditions": [
        { "field": "current_revenue", "operator": "contains", "values": ["10k", "20k", "50k"] }
      ]
    },
    "cold": {
      "matchType": "any",
      "conditions": [
        { "field": "investment_readiness", "operator": "contains", "values": ["no", "not sure"] }
      ]
    }
  },
  "booking": {
    "provider": "calendly",
    "calendly_api_key": "...",
    "calendly_event_type_uri": "...",
    "slot_presentation": {
      "max_slots": 5,
      "lookahead_days": 7,
      "preferred_times": ["10:00", "14:00", "16:00"],
      "timezone": "America/New_York"
    },
    "meeting_link": "https://zoom.us/j/...",
    "confirmation_message": "You're confirmed for {{date}} at {{time}}. Here's your meeting link: {{meeting_link}}",
    "buffer_minutes": 15,
    "fallback_link": "https://calendly.com/growthacademy/strategy-call"
  },
  "reminders": {
    "enabled": true,
    "schedule": ["24h", "1h"],
    "templates": {
      "24h": "Quick reminder: you have a call with {{company_name}} tomorrow at {{time}}. Here's your link: {{meeting_link}}",
      "1h": "Your call with {{company_name}} starts in 1 hour. See you at {{time}}! Link: {{meeting_link}}",
      "15min": "Starting in 15 min. Click to join: {{meeting_link}}"
    }
  },
  "noshow": {
    "grace_period_minutes": 15,
    "reengagement_attempts": 2,
    "reengagement_delays_hours": [0.5, 24],
    "message_template": "Hey {{name}}, looks like we missed you today. No worries — want to reschedule? Here are some times that work:"
  },
  "nurture": {
    "enabled": true,
    "sequences": {
      "warm": [
        { "delay_hours": 24, "message": "Hey {{name}}, just wanted to share a quick tip about {{topic}}..." },
        { "delay_hours": 72, "message": "A lot of our clients were in a similar spot before they started. Here's what changed for them..." },
        { "delay_hours": 168, "message": "{{name}}, I'd love to see if now is a better time to chat. Want to hop on a quick call?" }
      ],
      "cold": [
        { "delay_hours": 720, "message": "Hey {{name}}, just checking in. Things change fast — if you're ready to explore coaching, we're here." }
      ]
    },
    "requalify_after_sequence": true
  },
  "crm": {
    "provider": "gohighlevel",
    "api_key": "...",
    "location_id": "...",
    "field_mappings": {
      "phone": "phone",
      "name": "contactName",
      "email": "email",
      "score": "customField_score",
      "current_revenue": "customField_revenue",
      "main_challenge": "customField_challenge",
      "appointment_date": "customField_appointment",
      "conversation_summary": "notes"
    },
    "tags": {
      "hot": "AI-Setter-HOT",
      "warm": "AI-Setter-WARM",
      "cold": "AI-Setter-COLD",
      "booked": "AI-Setter-BOOKED",
      "no_show": "AI-Setter-NO-SHOW"
    },
    "pipeline_id": "...",
    "stage_mappings": {
      "qualified": "stage_1",
      "booked": "stage_2",
      "completed": "stage_3",
      "no_show": "stage_4"
    }
  },
  "messaging": {
    "whatsapp_provider": "meta",
    "twilio": {
      "account_sid": "...",
      "auth_token": "...",
      "from": "+15551234567"
    }
  },
  "notifications": {
    "hot_lead_alert": {
      "enabled": true,
      "recipients": [
        { "type": "whatsapp", "phone": "+15551234567" },
        { "type": "email", "address": "owner@growthacademy.com" }
      ]
    },
    "booking_alert": {
      "enabled": true,
      "recipients": [
        { "type": "whatsapp", "phone": "+15551234567" },
        { "type": "email", "address": "owner@growthacademy.com" }
      ]
    },
    "noshow_alert": {
      "enabled": true,
      "recipients": [
        { "type": "email", "address": "owner@growthacademy.com" }
      ]
    },
    "daily_summary": {
      "enabled": true,
      "time": "19:00",
      "recipients": [
        { "type": "email", "address": "owner@growthacademy.com" }
      ]
    },
    "weekly_summary": {
      "enabled": true,
      "day": "monday",
      "time": "09:00",
      "recipients": [
        { "type": "email", "address": "owner@growthacademy.com" }
      ]
    }
  }
}
```

### Task 1.8: Verify Foundation

- `npm install` succeeds
- `npm run lint` passes
- Existing tests pass (with minor adjustments for renamed package)
- Server starts with `npm run dev` and responds to health check
- Docker Compose builds and runs (agent + redis)

### Phase 1 Deliverables

| Deliverable | Verification |
|-------------|-------------|
| All STL source files copied | `ls -R src/` matches expected structure |
| package.json rebranded | `name: "setter-agent"`, no n8n references |
| docker-compose.yml cleaned | No n8n service |
| New conversation states added | REMINDER, RESCHEDULED in STATES enum |
| Supabase migration created | `002_setter_agent.sql` exists and is valid SQL |
| 3 new prompt files | `coaching.js`, `agency.js`, `high_ticket.js` |
| Prompt loader updated | `getPrompt('coaching', config)` returns valid prompt |
| Client config example | `client-config.example.json` with full setter schema |
| `npm install` works | Exit code 0 |
| `npm test` passes | All existing tests green |

---

## Phase 2: Active Booking Engine (Day 2-3)

**Goal**: Lead scored HOT → agent fetches real-time calendar availability → presents 3-5 slots conversationally → lead picks one → agent books it via API → sends confirmation with meeting link.

This is the **core revenue-impacting differentiator** (15-25% link conversion vs 40-60% active booking).

### Task 2.1: Calendly Integration

**File**: `src/integrations/calendar/calendly.js` (NEW)

```javascript
class CalendlyClient {
  constructor({ apiKey, eventTypeUri, timezone }) { ... }

  // Fetch available time slots for the next N days
  async getAvailability({ startDate, endDate, timezone }) {
    // GET /event_type_available_times
    // Params: event_type, start_time, end_time
    // Returns: { collection: [{ start_time, end_time, status }] }
  }

  // Create an invitee (book the appointment)
  async createBooking({ email, name, phone, startTime, timezone, questions }) {
    // POST /scheduled_events/{event_uuid}/invitees (or use scheduling link API)
    // Alternative: Use Calendly's one-off scheduling links API
    // Returns: { resource: { uri, name, email, event, ... } }
  }

  // Cancel a booking
  async cancelBooking(eventUuid, reason) {
    // POST /scheduled_events/{event_uuid}/cancellation
  }

  // Parse Calendly webhook payload
  static parseWebhook(payload) {
    // Handle: invitee.created, invitee.canceled
    // Returns: { bookingId, startsAt, attendee, status, ... }
  }

  // Verify Calendly webhook signature
  static verifySignature(signature, payload, webhookSigningKey) {
    // HMAC SHA256
  }
}
```

**API Reference**: Calendly API v2 (`https://api.calendly.com/v2`)
- Auth: `Authorization: Bearer {apiKey}`
- Get availability: `GET /event_type_available_times?event_type={uri}&start_time={iso}&end_time={iso}`
- Create scheduling link: `POST /scheduling_links` (generates one-time link for specific invitee)
- List events: `GET /scheduled_events`
- Cancel event: `POST /scheduled_events/{uuid}/cancellation`

**Important**: Calendly doesn't have a direct "create invitee" API for standard plans. The approach is:
1. Fetch availability via `/event_type_available_times`
2. Present slots to lead
3. Use `/scheduling_links` to create a single-use link OR
4. Parse the selected time and use the API to create the event directly (requires Calendly Enterprise or the newer `/one_off` endpoint)
5. **Fallback**: If API booking isn't available, create a pre-filled scheduling link with the selected time

### Task 2.2: Extend Cal.com Integration

**File**: `src/integrations/calendar/calcom.js` (EXTEND)

The existing Cal.com client already has `getAvailability()` and `createBooking()`. Extend:

```javascript
// Add to existing CalcomClient:

// Format available slots into presentable format
formatSlotsForPresentation(availableSlots, { maxSlots, preferredTimes, timezone }) {
  // Filter slots within preferred time windows
  // Sort by proximity to preferred times
  // Return top N formatted strings: "Tuesday, March 5 at 10:00 AM EST"
}

// Cancel an existing booking
async cancelBooking(bookingId, reason) {
  // DELETE /v1/bookings/{bookingId}
}

// Reschedule an existing booking
async rescheduleBooking(bookingId, newStartTime) {
  // PATCH /v1/bookings/{bookingId}/reschedule
}
```

### Task 2.3: Booking Manager Abstraction

**File**: `src/integrations/calendar/booking-manager.js` (NEW)

```javascript
class BookingManager {
  constructor({ calendarConfig, tenantId }) {
    // Initialize the correct calendar client based on config.booking.provider
    // this.provider = 'calendly' | 'calcom'
    // this.client = new CalendlyClient({...}) | new CalcomClient({...})
    // this.config = calendarConfig.slot_presentation
  }

  // Fetch and format available slots
  async getAvailableSlots() {
    // 1. Calculate date range (today → today + lookahead_days)
    // 2. Call provider.getAvailability()
    // 3. Filter by preferred_times if configured
    // 4. Apply buffer_minutes between slots
    // 5. Limit to max_slots
    // 6. Format for conversational presentation
    // Returns: {
    //   slots: [
    //     { index: 1, startTime: ISO, endTime: ISO, display: "Tuesday at 10:00 AM" },
    //     ...
    //   ],
    //   presentationText: "I have:\n1. Tuesday at 10am\n2. Wednesday at 2pm\n..."
    // }
  }

  // Parse user's slot selection from free text
  async parseSlotSelection(userMessage, availableSlots) {
    // Try regex first: "1", "the first one", "Tuesday", "10am"
    // Fallback: GPT-4o Mini to extract selection
    // Returns: selectedSlot or null
  }

  // Book the selected slot
  async createBooking({ slot, leadPhone, leadName, leadEmail }) {
    // 1. Call provider.createBooking()
    // 2. Store in Supabase appointments table
    // 3. Return: { bookingId, scheduledAt, meetingLink, confirmationText }
  }

  // Cancel a booking
  async cancelBooking(appointmentId) {
    // 1. Look up appointment in Supabase
    // 2. Call provider.cancelBooking()
    // 3. Update Supabase status = 'cancelled'
  }

  // Reschedule a booking
  async rescheduleBooking(appointmentId, newSlot) {
    // 1. Cancel old booking
    // 2. Create new booking
    // 3. Update Supabase: old = 'rescheduled', new = 'scheduled'
  }

  // Graceful fallback: return booking link if API fails
  getFallbackLink() {
    // Returns config.booking.fallback_link or config.booking.calendly_link
  }
}
```

### Task 2.4: Update Qualification Engine for Booking Flow

**File**: `src/workflows/qualification-engine.js` (EXTEND)

This is the most significant change. The qualification engine needs a new state handler for active booking.

**Changes to `processMessage()`**:

```javascript
async processMessage(phone, message, leadData) {
  const conversation = await this.conversationManager.getOrCreate(phone, leadData);

  switch (conversation.state) {
    case STATES.INIT:
      return this.handleInit(phone, message, conversation);
    case STATES.QUALIFYING:
      return this.handleQualifying(phone, message, conversation);
    case STATES.SCORING:
      return this.handleScoring(phone, conversation);
    case STATES.BOOKING:
      return this.handleBooking(phone, message, conversation);  // HEAVILY MODIFIED
    // ... other states
  }
}
```

**New `handleScoring()` behavior** — when score is HOT, transition to BOOKING and immediately fetch slots:

```javascript
async handleScoring(phone, conversation) {
  const scoreResult = scoreLead(conversation.qualificationData, this.scoringLogic);
  await this.conversationManager.setScore(phone, scoreResult);

  if (scoreResult.score === 'hot') {
    await this.conversationManager.updateState(phone, STATES.BOOKING);

    // Fetch available slots
    try {
      const { slots, presentationText } = await this.bookingManager.getAvailableSlots();

      if (slots.length > 0) {
        // Store slots in conversation for later reference
        await this.conversationManager.updateField(phone, 'pendingSlots', slots);

        const response = this.compileTemplate(
          this.responseTemplates.bookingOffer + '\n\n' + presentationText,
          { lead_name: conversation.leadData.name }
        );
        return { text: response, state: STATES.BOOKING, action: 'present_slots', score: scoreResult };
      } else {
        // No slots available — fall back to link
        const fallbackLink = this.bookingManager.getFallbackLink();
        return {
          text: `I'd love to get you on a call but my calendar is pretty full this week. Here's a link to find a time that works: ${fallbackLink}`,
          state: STATES.BOOKING,
          action: 'fallback_link',
          score: scoreResult
        };
      }
    } catch (error) {
      // Calendar API down — graceful fallback
      const fallbackLink = this.bookingManager.getFallbackLink();
      return {
        text: `Let me get you scheduled! Here's the booking link: ${fallbackLink}`,
        state: STATES.BOOKING,
        action: 'fallback_link',
        score: scoreResult
      };
    }
  }

  // WARM / COLD routing unchanged from STL
  // ...
}
```

**New `handleBooking()` behavior** — parse slot selection, book, confirm:

```javascript
async handleBooking(phone, message, conversation) {
  const pendingSlots = conversation.pendingSlots;

  if (!pendingSlots || pendingSlots.length === 0) {
    // Already booked or no slots — check for booking confirmation
    return this.handleBookingConfirmation(phone, message, conversation);
  }

  // Try to parse the user's slot selection
  const selectedSlot = await this.bookingManager.parseSlotSelection(message, pendingSlots);

  if (!selectedSlot) {
    // Couldn't parse — ask again
    return {
      text: "Sorry, I didn't quite catch that. Could you tell me which time slot works for you? Just say the number (1, 2, 3...) or the day and time.",
      state: STATES.BOOKING,
      action: 'reprompt_slot'
    };
  }

  // Book the selected slot
  try {
    const booking = await this.bookingManager.createBooking({
      slot: selectedSlot,
      leadPhone: phone,
      leadName: conversation.leadData.name || 'Lead',
      leadEmail: conversation.leadData.email || ''
    });

    // Update conversation with appointment details
    await this.conversationManager.updateField(phone, 'appointmentId', booking.appointmentId);
    await this.conversationManager.updateField(phone, 'appointmentAt', booking.scheduledAt);
    await this.conversationManager.updateField(phone, 'meetingLink', booking.meetingLink);
    await this.conversationManager.updateField(phone, 'pendingSlots', null);
    await this.conversationManager.updateState(phone, STATES.REMINDER);

    const confirmationText = this.compileTemplate(
      this.responseTemplates.bookingConfirmation,
      {
        lead_name: conversation.leadData.name,
        date: formatDate(booking.scheduledAt),
        time: formatTime(booking.scheduledAt, this.config.company.timezone),
        meeting_link: booking.meetingLink,
        owner_name: this.config.company.owner_name
      }
    );

    return {
      text: confirmationText,
      state: STATES.REMINDER,
      action: 'booked',
      booking: {
        appointmentId: booking.appointmentId,
        scheduledAt: booking.scheduledAt,
        meetingLink: booking.meetingLink
      }
    };
  } catch (error) {
    // Booking failed — fall back to link
    const fallbackLink = this.bookingManager.getFallbackLink();
    return {
      text: `I'm having a bit of trouble booking that slot directly. No worries — here's a link where you can grab it: ${fallbackLink}`,
      state: STATES.BOOKING,
      action: 'fallback_link'
    };
  }
}
```

### Task 2.5: Update index.js for Booking Integration

**File**: `src/index.js`

Add booking-related logic to the main webhook handlers:

1. After `processMessage()` returns with `action: 'booked'`, schedule reminders
2. Add `syncBookingToCRM()` to update CRM with appointment details
3. Send booking alert to business owner

```javascript
// In the WhatsApp/Twilio webhook handler, after processMessage():
if (response.action === 'booked' && response.booking) {
  // Schedule reminders
  await services.reminderEngine.scheduleReminders(
    response.booking.appointmentId,
    response.booking.scheduledAt,
    phone,
    tenant
  );

  // Sync booking to CRM
  await syncBookingToCRM(req, phone, response.booking, conversation.leadData, tenant.config.crm.provider);

  // Send booking alert
  await services.alerts.sendBookingAlert({
    phone,
    leadName: conversation.leadData.name,
    appointmentAt: response.booking.scheduledAt,
    meetingLink: response.booking.meetingLink,
    source: conversation.leadData.source
  });
}
```

### Task 2.6: Update Tenant Services Factory

**File**: `src/services/tenant-services-factory.js`

Add `BookingManager` instantiation:

```javascript
// In buildServices():
const BookingManager = require('../integrations/calendar/booking-manager');

// Add to services object:
bookingManager: new BookingManager({
  calendarConfig: tenant.config.booking,
  tenantId: tenant.id
}),
```

Pass `bookingManager` to `QualificationEngine` constructor.

### Task 2.7: Tests for Booking Flow

**File**: `tests/booking-manager.test.js` (NEW)

Test cases:
- `getAvailableSlots()` returns formatted slots from Calendly
- `getAvailableSlots()` returns formatted slots from Cal.com
- `parseSlotSelection()` parses "1", "the first one", "Tuesday at 10am"
- `createBooking()` calls correct provider and saves to Supabase
- Fallback to link when API fails
- `cancelBooking()` removes appointment and cancels via provider
- `rescheduleBooking()` cancels old + creates new

**File**: `tests/calendly.test.js` (NEW)

Test cases:
- `getAvailability()` calls correct Calendly endpoint
- `createBooking()` creates invitee/scheduling link
- `parseWebhook()` handles invitee.created and invitee.canceled
- `verifySignature()` validates HMAC
- Error handling for rate limits and API failures

**File**: Update `tests/qualification-engine.test.js`

Add test cases:
- HOT score → slots presented → slot selected → booking created → REMINDER state
- HOT score → no slots available → fallback link sent
- HOT score → API error → fallback link sent
- Invalid slot selection → reprompt
- Booking creation failure → fallback link

### Phase 2 Deliverables

| Deliverable | Verification |
|-------------|-------------|
| `calendly.js` integration | Unit tests pass for availability + booking |
| `calcom.js` extended | Cancel + reschedule methods work |
| `booking-manager.js` abstraction | Works with both Calendly and Cal.com |
| Qualification engine updated | HOT → slot presentation → booking flow |
| Fallback to link on failure | Calendar API down → link sent |
| Slot selection parsing | "1", "Tuesday", "10am" all work |
| CRM booking sync | Appointment data reaches CRM |
| Tests: 20+ new test cases | All green |

---

## Phase 3: Reminders & No-Show Handling (Day 3-4)

**Goal**: Scheduled reminders at 24h/1h/15min before appointments. Detect no-shows. Auto-reengage with rescheduling flow.

### Task 3.1: Reminder Engine

**File**: `src/workflows/reminder-engine.js` (NEW)

```javascript
class ReminderEngine {
  constructor({
    redisUrl,
    tenantId,
    supabase,
    messagingClient,    // WhatsApp or Twilio
    reminderConfig,     // From tenant.config.reminders
    companyConfig       // For timezone, name
  }) {
    // Redis sorted set key: stl:{tenantId}:reminders
    // Polling interval: configurable (default 60s)
  }

  // Schedule all reminders for a newly booked appointment
  async scheduleReminders(appointmentId, scheduledAt, phone, tenant) {
    // Calculate reminder times based on config.reminders.schedule
    // For each: ['24h', '1h', '15min'] (if enabled)
    //   - Compute send timestamp: scheduledAt - offset
    //   - Skip if send time is in the past
    //   - Add to Redis sorted set: score = unix timestamp, member = JSON payload
    //
    // Payload: { appointmentId, phone, tenantId, reminderType, messageTemplate, meetingLink, scheduledAt }
  }

  // Remove all pending reminders for an appointment (on cancel/reschedule)
  async cancelReminders(appointmentId) {
    // Scan sorted set for members matching appointmentId
    // ZREM each matching member
    // Log cancellation
  }

  // Start the polling loop (called on server start)
  startPolling() {
    // setInterval(pollAndSend, REMINDER_POLL_INTERVAL_MS)
    // Store interval ID for cleanup
  }

  // Stop polling (for graceful shutdown)
  stopPolling() {
    // clearInterval
  }

  // Core polling function
  async pollAndSend() {
    // 1. ZRANGEBYSCORE stl:{tenantId}:reminders -inf {nowTimestamp} LIMIT 0 50
    // 2. For each due reminder:
    //    a. Compile message template with variables
    //    b. Send via messaging client (WhatsApp/SMS)
    //    c. Update Supabase: appointments.reminder_{type}_sent = true
    //    d. ZREM the processed reminder from sorted set
    //    e. Log: "Reminder sent: {type} for appointment {id}"
    // 3. Handle send failures: log error, retry on next poll (don't ZREM)
  }

  // Get pending reminders count (for admin stats)
  async getPendingCount() {
    // ZCARD stl:{tenantId}:reminders
  }
}
```

**Redis Key Schema**:
```
Key:    stl:{tenantId}:reminders (sorted set)
Score:  Unix timestamp of send time
Member: JSON string {
  appointmentId: "uuid",
  phone: "+15551234567",
  tenantId: "uuid",
  reminderType: "24h|1h|15min",
  messageTemplate: "Quick reminder: you have a call...",
  meetingLink: "https://zoom.us/j/...",
  scheduledAt: "2024-03-05T14:00:00Z",
  companyName: "Growth Academy",
  ownerName: "John Smith"
}
```

### Task 3.2: No-Show Handler

**File**: `src/workflows/noshow-handler.js` (NEW)

```javascript
class NoShowHandler {
  constructor({
    redisUrl,
    tenantId,
    supabase,
    messagingClient,
    bookingManager,
    conversationManager,
    noshowConfig,       // From tenant.config.noshow
    companyConfig
  }) {
    // Polling based: check for appointments past their time + grace period
  }

  // Start no-show detection polling
  startPolling() {
    // setInterval(detectNoShows, 5 * 60 * 1000)  // Every 5 minutes
  }

  stopPolling() { ... }

  // Detect appointments that are past due without a "completed" status
  async detectNoShows() {
    // 1. Query Supabase: appointments WHERE
    //    status = 'scheduled'
    //    AND scheduled_at < (now - grace_period_minutes)
    //    AND tenant_id = this.tenantId
    // 2. For each detected no-show:
    //    a. Update appointment status = 'no_show'
    //    b. Update conversation state = ABANDONED or trigger re-engagement
    //    c. Call handleNoShow()
  }

  // Handle a single no-show
  async handleNoShow(appointment) {
    // 1. Check no_show_followup_count
    // 2. If count < max attempts (config.noshow.reengagement_attempts):
    //    a. Schedule re-engagement message
    //    b. Fetch fresh availability
    //    c. Send: "Hey {name}, looks like we missed you. Want to reschedule? Here are times:"
    //    d. Increment no_show_followup_count
    //    e. Update conversation state → RESCHEDULED
    // 3. If count >= max attempts:
    //    a. Tag in CRM as NO_SHOW
    //    b. Move to nurture sequence (if configured)
    //    c. Update conversation state → NURTURE
  }

  // Handle rescheduling response from a no-show lead
  async handleRescheduleResponse(phone, message, conversation) {
    // Reuse booking-manager slot selection + booking flow
    // On success: new appointment, new reminders, state → REMINDER
    // On failure or timeout: move to NURTURE
  }

  // Mark appointment as completed (from calendar webhook)
  async markCompleted(appointmentId) {
    // Update Supabase: status = 'completed'
    // Update conversation state → COMPLETE
    // Prevents no-show detection from triggering
  }
}
```

### Task 3.3: Wire Calendar Webhooks for Completion/Cancellation

**File**: `src/index.js` (EXTEND)

Update Calendly and Cal.com webhook handlers:

```javascript
// POST /webhook/:tenantSlug/calendly
app.post('/webhook/:tenantSlug/calendly', resolveTenant, async (req, res) => {
  // ... existing signature verification ...

  const event = CalendlyClient.parseWebhook(req.body);

  switch (event.type) {
    case 'invitee.created':
      // Booking confirmed externally (e.g., lead used link instead of agent)
      // Create/update appointment in Supabase
      // Schedule reminders
      break;

    case 'invitee.canceled':
      // Appointment cancelled
      // Cancel reminders
      // Update conversation state
      // Send cancellation acknowledgment to lead
      break;
  }

  res.status(200).json({ received: true });
});

// POST /webhook/:tenantSlug/calcom — similar pattern
```

### Task 3.4: Integrate Workers into Server Lifecycle

**File**: `src/index.js` (EXTEND)

Start reminder and no-show workers when server boots:

```javascript
// After Express app is set up and listening:
const activeWorkers = new Map(); // tenantId → { reminderEngine, noshowHandler }

// On tenant activation / first webhook:
function startWorkersForTenant(tenant, services) {
  if (activeWorkers.has(tenant.id)) return;

  services.reminderEngine.startPolling();
  services.noshowHandler.startPolling();
  activeWorkers.set(tenant.id, {
    reminderEngine: services.reminderEngine,
    noshowHandler: services.noshowHandler
  });
}

// Graceful shutdown:
process.on('SIGTERM', async () => {
  for (const [tenantId, workers] of activeWorkers) {
    workers.reminderEngine.stopPolling();
    workers.noshowHandler.stopPolling();
  }
  // ... close Redis, Express server ...
});
```

### Task 3.5: Update Tenant Services Factory for Workers

**File**: `src/services/tenant-services-factory.js` (EXTEND)

```javascript
// In buildServices():
const ReminderEngine = require('../workflows/reminder-engine');
const NoShowHandler = require('../workflows/noshow-handler');

// Add:
reminderEngine: new ReminderEngine({
  redisUrl: process.env.REDIS_URL,
  tenantId: tenant.id,
  supabase,
  messagingClient: services.whatsapp || services.twilio,
  reminderConfig: tenant.config.reminders,
  companyConfig: tenant.config.company
}),

noshowHandler: new NoShowHandler({
  redisUrl: process.env.REDIS_URL,
  tenantId: tenant.id,
  supabase,
  messagingClient: services.whatsapp || services.twilio,
  bookingManager: services.bookingManager,
  conversationManager: services.qualificationEngine.conversationManager,
  noshowConfig: tenant.config.noshow,
  companyConfig: tenant.config.company
}),
```

### Task 3.6: Tests

**File**: `tests/reminder-engine.test.js` (NEW)

Test cases:
- `scheduleReminders()` adds correct entries to Redis sorted set
- Reminder at correct timestamps (24h, 1h, 15min before appointment)
- Skips reminders whose send time is already past
- `pollAndSend()` sends due reminders and removes from set
- `pollAndSend()` handles send failures gracefully (leaves in set for retry)
- `cancelReminders()` removes all reminders for an appointment
- `getPendingCount()` returns accurate count
- Template compilation with variables

**File**: `tests/noshow-handler.test.js` (NEW)

Test cases:
- Detects no-show after grace period
- Does not detect no-show before grace period
- Sends re-engagement message with fresh slots
- Respects max re-engagement attempts
- Moves to nurture after max attempts
- `markCompleted()` prevents no-show detection
- Rescheduling flow creates new appointment and reminders
- CRM tagged with NO_SHOW

### Phase 3 Deliverables

| Deliverable | Verification |
|-------------|-------------|
| `reminder-engine.js` | Schedules, sends, cancels reminders via Redis sorted set |
| `noshow-handler.js` | Detects no-shows, re-engages, reschedules |
| Calendar webhooks wired | Cancellation → cancel reminders, completion → mark complete |
| Workers start/stop with server | Graceful shutdown cleans up all pollers |
| Tests: 15+ new test cases | All green |

---

## Phase 4: Nurture Engine (Day 4-5)

**Goal**: Warm leads enter a timed message sequence. After sequence completes, attempt re-qualification. Cold leads get monthly check-ins.

### Task 4.1: Nurture Engine

**File**: `src/workflows/nurture-engine.js` (NEW)

```javascript
class NurtureEngine {
  constructor({
    redisUrl,
    tenantId,
    supabase,
    messagingClient,
    conversationManager,
    qualificationEngine,
    nurtureConfig,       // From tenant.config.nurture
    companyConfig
  }) {
    // Redis sorted set key: stl:{tenantId}:nurture
    // Polling interval: 300 seconds (5 min)
  }

  // Start a nurture sequence for a lead
  async startSequence(phone, sequenceType, conversationId) {
    // 1. Look up sequence config: config.nurture.sequences[sequenceType]
    // 2. Create nurture_entries row in Supabase
    // 3. Calculate first send time: now + sequence[0].delay_hours
    // 4. Add to Redis sorted set
    // Returns: nurtureEntryId
  }

  // Cancel an active nurture sequence (e.g., lead re-engaged)
  async cancelSequence(phone) {
    // 1. Update Supabase: status = 'cancelled'
    // 2. Remove from Redis sorted set
  }

  // Start the polling loop
  startPolling() {
    // setInterval(pollAndSend, NURTURE_POLL_INTERVAL_MS)
  }

  stopPolling() { ... }

  // Core polling function
  async pollAndSend() {
    // 1. ZRANGEBYSCORE stl:{tenantId}:nurture -inf {nowTimestamp} LIMIT 0 20
    // 2. For each due nurture message:
    //    a. Fetch nurture_entry from Supabase (to get current_step, total_steps)
    //    b. Get sequence config for this step
    //    c. Compile message template with variables
    //    d. Send via messaging client
    //    e. Advance step: current_step += 1
    //    f. If more steps: calculate next send time, add new entry to Redis
    //    g. If sequence complete:
    //       - Update Supabase: status = 'completed'
    //       - If requalify_after_sequence: trigger re-qualification attempt
    //    h. ZREM the processed entry
  }

  // Re-qualification attempt after nurture sequence
  async attemptRequalification(phone, tenantConfig) {
    // 1. Get existing conversation
    // 2. Reset state to QUALIFYING
    // 3. Send re-engagement message: "Hey {name}, I'd love to see if now is a better time..."
    // 4. Process any response through normal qualification flow
  }

  // Get active nurture sequences count (for admin stats)
  async getActiveCount() {
    // Query Supabase: nurture_entries WHERE status = 'active' AND tenant_id = this.tenantId
  }
}
```

**Redis Key Schema**:
```
Key:    stl:{tenantId}:nurture (sorted set)
Score:  Unix timestamp of next send time
Member: JSON string {
  nurtureEntryId: "uuid",
  phone: "+15551234567",
  tenantId: "uuid",
  sequenceType: "warm",
  currentStep: 0,
  conversationId: "conv_..."
}
```

### Task 4.2: Wire Nurture into Scoring Flow

**File**: `src/workflows/qualification-engine.js` (EXTEND)

When a lead is scored WARM:

```javascript
async handleScoring(phone, conversation) {
  const scoreResult = scoreLead(...);

  if (scoreResult.score === 'warm') {
    await this.conversationManager.updateState(phone, STATES.NURTURE);

    // Start nurture sequence
    const nurtureId = await this.nurtureEngine.startSequence(
      phone, 'warm', conversation.id
    );
    await this.conversationManager.updateField(phone, 'nurtureSequenceId', nurtureId);

    return {
      text: this.compileTemplate(this.responseTemplates.nurture, { lead_name: conversation.leadData.name }),
      state: STATES.NURTURE,
      action: 'nurture_started',
      score: scoreResult
    };
  }

  // COLD: optional nurture or park
  if (scoreResult.score === 'cold') {
    if (this.config.nurture?.sequences?.cold) {
      await this.nurtureEngine.startSequence(phone, 'cold', conversation.id);
    }
    // ... existing PARKED logic
  }
}
```

### Task 4.3: Handle Responses During Nurture

When a lead in NURTURE state responds to a message:

```javascript
// In processMessage(), add case for NURTURE state:
case STATES.NURTURE:
  // Lead re-engaged! Cancel nurture, restart qualification
  await this.nurtureEngine.cancelSequence(phone);
  await this.conversationManager.updateState(phone, STATES.QUALIFYING);
  return this.handleQualifying(phone, message, conversation);
```

### Task 4.4: Update Tenant Services Factory

Add `nurtureEngine` to the services built per tenant.

### Task 4.5: Tests

**File**: `tests/nurture-engine.test.js` (NEW)

Test cases:
- `startSequence()` creates Supabase entry + Redis entry
- `pollAndSend()` sends messages at correct intervals
- Step advancement works (0 → 1 → 2 → complete)
- Sequence completion triggers re-qualification (if configured)
- `cancelSequence()` removes from both Redis and updates Supabase
- Lead response during nurture cancels sequence and re-qualifies
- Cold nurture sequence works independently
- Template compilation with lead data
- Multiple concurrent sequences for different leads

### Phase 4 Deliverables

| Deliverable | Verification |
|-------------|-------------|
| `nurture-engine.js` | Starts, advances, completes sequences via Redis + Supabase |
| Warm leads auto-enter nurture | WARM score → nurture started |
| Re-qualification on sequence complete | Re-engage message sent, state → QUALIFYING |
| Lead response cancels nurture | Active nurture cancelled on response |
| Tests: 10+ new test cases | All green |

---

## Phase 5: GoHighLevel CRM (Day 5-6)

**Goal**: Full GoHighLevel integration — the #1 CRM for coaches and agency owners.

### Task 5.1: GoHighLevel Client

**File**: `src/integrations/crm/gohighlevel.js` (NEW)

```javascript
class GoHighLevelClient {
  constructor({ apiKey, locationId }) {
    // Base URL: https://services.leadconnectorhq.com
    // Auth: Authorization: Bearer {apiKey}
    // Required header: Version: 2021-07-28
  }

  // Contact Management
  async createContact(contactData) {
    // POST /contacts/
    // Body: { firstName, lastName, email, phone, locationId, tags, customFields }
    // Returns: { contact: { id, ... } }
  }

  async updateContact(contactId, contactData) {
    // PUT /contacts/{contactId}
  }

  async findContact(email, phone) {
    // GET /contacts/search?query={phone}&locationId={locationId}
    // Returns: { contacts: [...] }
  }

  async upsertContact(contactData) {
    // Find by phone → update if exists → create if not
  }

  // Tag Management
  async addTags(contactId, tags) {
    // POST /contacts/{contactId}/tags
    // Body: { tags: ["AI-Setter-HOT", "AI-Setter-BOOKED"] }
  }

  async removeTags(contactId, tags) {
    // DELETE /contacts/{contactId}/tags
    // Body: { tags: [...] }
  }

  // Opportunity (Deal) Management
  async createOpportunity(opportunityData) {
    // POST /opportunities/
    // Body: { pipelineId, pipelineStageId, contactId, name, monetaryValue, ... }
  }

  async updateOpportunity(opportunityId, data) {
    // PUT /opportunities/{opportunityId}
  }

  async updateOpportunityStage(opportunityId, stageId) {
    // PUT /opportunities/{opportunityId}
    // Body: { pipelineStageId: stageId }
  }

  // Notes / Activities
  async addNote(contactId, body) {
    // POST /contacts/{contactId}/notes
    // Body: { body }
  }

  async addActivity(contactId, activityData) {
    // POST /contacts/{contactId}/tasks (or custom activity)
  }

  // Custom Fields
  async getCustomFields() {
    // GET /locations/{locationId}/customFields
    // Used during onboarding to map fields
  }
}
```

**GHL API Reference** (v2):
- Base: `https://services.leadconnectorhq.com`
- Auth: `Authorization: Bearer {API_KEY}` + `Version: 2021-07-28`
- Contacts: CRUD + search + tags
- Opportunities: Create/update + pipeline stage management
- Notes: Per-contact note creation
- Custom fields: Per-location custom field mapping

### Task 5.2: Wire GHL into Main Webhook Flow

**File**: `src/index.js` (EXTEND)

Add GHL sync alongside HubSpot and Pipedrive in `syncToCRM()`:

```javascript
async function syncToCRM(req, phone, response, leadContext) {
  const { services, tenant } = req;
  const crmProvider = tenant.config.crm?.provider;

  switch (crmProvider) {
    case 'hubspot':
      await syncToHubspot(services, tenant.config, ...);
      break;
    case 'pipedrive':
      await syncToPipedrive(services, tenant.config, ...);
      break;
    case 'gohighlevel':
      await syncToGoHighLevel(services, tenant.config, ...);
      break;
  }
}

async function syncToGoHighLevel(services, tenantConfig, baseRecord, scoreResult, phone, name) {
  const ghl = services.gohighlevel;
  const crmConfig = tenantConfig.crm;

  // 1. Upsert contact with field mappings
  const contact = await ghl.upsertContact({
    phone,
    firstName: name?.split(' ')[0] || '',
    lastName: name?.split(' ').slice(1).join(' ') || '',
    email: baseRecord.email || '',
    locationId: crmConfig.location_id,
    customFields: mapFields(baseRecord, crmConfig.field_mappings)
  });

  // 2. Add score tag
  const scoreTag = crmConfig.tags[scoreResult.score];
  if (scoreTag) {
    await ghl.addTags(contact.id, [scoreTag]);
  }

  // 3. Create opportunity if HOT
  if (scoreResult.score === 'hot') {
    await ghl.createOpportunity({
      pipelineId: crmConfig.pipeline_id,
      pipelineStageId: crmConfig.stage_mappings.qualified,
      contactId: contact.id,
      name: `${name || phone} - AI Setter Lead`,
      monetaryValue: 0
    });
  }

  // 4. Add conversation summary as note
  if (baseRecord.summary) {
    await ghl.addNote(contact.id, baseRecord.summary);
  }
}
```

### Task 5.3: GHL Booking Sync

When an appointment is booked, update GHL:

```javascript
async function syncBookingToGHL(services, tenantConfig, phone, booking, leadData) {
  const ghl = services.gohighlevel;
  const crmConfig = tenantConfig.crm;

  // Find contact
  const contact = await ghl.findContact(null, phone);
  if (!contact) return;

  // Add BOOKED tag
  await ghl.addTags(contact.id, [crmConfig.tags.booked]);

  // Update opportunity stage
  // (look up opportunity by contact, update stage to 'booked')
  await ghl.updateOpportunityStage(
    contact.opportunityId,
    crmConfig.stage_mappings.booked
  );

  // Add appointment note
  await ghl.addNote(contact.id, `Appointment booked: ${booking.scheduledAt}\nMeeting link: ${booking.meetingLink}`);
}
```

### Task 5.4: Update Tenant Services Factory

```javascript
// In buildServices():
const GoHighLevelClient = require('../integrations/crm/gohighlevel');

// Add to services:
if (tenant.config.crm?.provider === 'gohighlevel') {
  services.gohighlevel = new GoHighLevelClient({
    apiKey: tenant.secrets.ghl_api_key || tenant.config.crm.api_key,
    locationId: tenant.config.crm.location_id
  });
}
```

### Task 5.5: Tests

**File**: `tests/gohighlevel.test.js` (NEW)

Test cases:
- `createContact()` sends correct payload
- `updateContact()` sends correct PATCH
- `findContact()` searches by phone
- `upsertContact()` creates if not found, updates if found
- `addTags()` adds tags to contact
- `removeTags()` removes tags
- `createOpportunity()` creates with correct pipeline/stage
- `updateOpportunityStage()` changes stage
- `addNote()` creates note on contact
- Field mapping applies correctly
- Error handling: API 429 (rate limit), 401 (auth), 500 (server error)

### Phase 5 Deliverables

| Deliverable | Verification |
|-------------|-------------|
| `gohighlevel.js` CRM client | All CRUD operations work |
| Contact sync | Upsert on first message, update on qualification |
| Tag management | HOT/WARM/COLD/BOOKED/NO_SHOW tags applied |
| Opportunity pipeline | Deal created for HOT, stage updated on booking |
| Booking sync | Appointment details reach GHL |
| Conversation notes | Full transcript as note |
| Tests: 12+ test cases | All green |

---

## Phase 6: Alerts & Reporting (Day 6-7)

**Goal**: Booking alerts, no-show alerts, weekly summary report, admin API stats.

### Task 6.1: Extend Alerts Service

**File**: `src/workflows/alerts.js` (EXTEND)

Add new alert methods:

```javascript
// Booking Alert — sent when appointment is booked
async sendBookingAlert(payload) {
  // payload: { phone, leadName, appointmentAt, meetingLink, source }
  // WhatsApp: "📅 New appointment booked! {leadName} ({phone}) — {date} at {time}"
  // Email: HTML with lead details, appointment time, meeting link, lead score
}

// No-Show Alert — sent when no-show detected
async sendNoShowAlert(payload) {
  // payload: { phone, leadName, appointmentAt, reengagementStatus }
  // Email: "{leadName} missed their appointment at {time}. Re-engagement initiated."
}

// Weekly Summary Report
async buildWeeklySummary(startDate, endDate) {
  // Query Supabase for the date range:
  // - Total leads by source
  // - Score distribution
  // - Appointments booked
  // - Appointments completed
  // - No-shows
  // - Nurture sequences started/completed
  // - Average response time
  // - Week-over-week comparison
  // Returns structured data for email template
}

// Start weekly summary scheduler
startWeeklySummaryScheduler() {
  // Check every 60 seconds if current day+time matches config
  // e.g., Monday at 09:00
}
```

### Task 6.2: Daily Summary Enhancement

Update `buildDailySummary()` to include setter-specific metrics:

```javascript
async buildDailySummary(dateLabel) {
  // Existing: total, hot, warm, cold, avgResponseTime
  // NEW additions:
  // - appointmentsBooked: count of appointments created today
  // - appointmentsCompleted: count of appointments completed today
  // - noShows: count of no-shows today
  // - reminderssSent: count of reminders sent today
  // - nurtureMessagesSent: count of nurture messages sent today
  // - bookingRate: appointmentsBooked / hot leads
  // - topSources: [{source, count, bookingRate}]
}
```

### Task 6.3: Admin API Extensions

**File**: `src/routes/admin.js` (EXTEND)

Add new endpoints:

```javascript
// Appointment statistics
GET /admin/tenants/:id/appointments
  // Query params: ?status=scheduled&from=2024-03-01&to=2024-03-31
  // Returns: { total, scheduled, completed, no_shows, cancelled, rescheduled, bookingRate }

// Nurture statistics
GET /admin/tenants/:id/nurture
  // Returns: { active, completed, cancelled, requalified }

// Reminder statistics
GET /admin/tenants/:id/reminders
  // Returns: { pending, sent_today, delivery_rate }

// Detailed lead view (with appointment + nurture status)
GET /admin/tenants/:id/leads
  // Returns: [{ phone, name, score, appointmentStatus, nurtureStatus, lastActivity }]
```

### Task 6.4: Email Templates

Create HTML email templates for:
1. **Hot lead alert** — red accent, lead details, score reason, booking link
2. **Booking alert** — green accent, appointment details, meeting link, lead summary
3. **No-show alert** — orange accent, missed appointment details, re-engagement status
4. **Daily summary** — table layout with metrics, score breakdown, booking stats
5. **Weekly summary** — charts-style layout with week-over-week trends

Templates should be inline-styled (email-safe) and use `{{variable}}` placeholders.

### Task 6.5: Tests

Update `tests/admin-api.test.js` with new endpoint tests.

### Phase 6 Deliverables

| Deliverable | Verification |
|-------------|-------------|
| Booking alert | WhatsApp + email on appointment booked |
| No-show alert | Email on no-show detected |
| Daily summary enhanced | Includes booking rate, no-shows, reminders |
| Weekly summary | Sent on configured day with trends |
| Admin API: 4 new endpoints | Return correct stats |
| Email templates | Styled, responsive, correct variables |

---

## Phase 7: Testing & Hardening (Day 7-8)

**Goal**: Full E2E test coverage, load testing, error scenario handling, documentation.

### Task 7.1: E2E Integration Test

**File**: `tests/e2e-full-flow.test.js` (NEW)

Test the complete lifecycle:

```
1. POST /webhook/:tenantSlug/whatsapp → lead arrives
2. Agent sends greeting + first question
3. Lead responds → agent asks next question (×3-4)
4. Agent scores lead as HOT
5. Agent fetches availability, presents slots
6. Lead selects slot
7. Agent books appointment, sends confirmation
8. Reminders scheduled in Redis
9. 24h reminder sent
10. 1h reminder sent
11. Appointment time passes → completion or no-show
12. If no-show: re-engagement sent, fresh slots presented
13. CRM synced at each step
14. Alerts sent to business owner
```

### Task 7.2: Error Scenario Tests

**File**: `tests/error-scenarios.test.js` (NEW)

Test degraded conditions:
- Calendar API returns 500 → fallback to booking link
- Calendar API returns 429 (rate limit) → retry with backoff
- CRM sync fails → log error, don't block conversation
- Redis connection lost during reminder poll → graceful recovery
- Supabase unreachable during appointment save → retry
- OpenAI API timeout → retry once, then generic response
- WhatsApp send fails → log, retry on next message
- Malformed webhook payload → 400 response, no crash
- Duplicate webhook delivery → dedup works
- Lead sends message during REMINDER state → handle gracefully
- Concurrent messages from same lead → conversation lock prevents race

### Task 7.3: Load Testing

Create a load test script to simulate concurrent conversations:

**File**: `scripts/load-test.js`

```javascript
// Simulate 50 concurrent conversations:
// 1. Send initial webhook for 50 different phone numbers
// 2. Wait for responses
// 3. Send qualification answers
// 4. Verify all conversations complete without errors
// 5. Measure: avg response time, p95 response time, error rate
```

### Task 7.4: Security Hardening

- Verify all webhook signature verification works
- Ensure no PII in logs (phone masking)
- Verify admin API key protection
- Rate limit webhook endpoints (express-rate-limit)
- Validate tenant config on creation (prevent injection via config fields)
- Sanitize all GPT prompt inputs (no prompt injection via user messages)

### Task 7.5: Documentation

**File**: `README.md` (REWRITE)

Sections:
1. Overview — what the Setter Agent does
2. Architecture diagram (ASCII)
3. Quick start (Docker Compose)
4. Environment variables reference
5. Tenant onboarding guide (Admin API examples)
6. Webhook setup guide (per platform)
7. Calendar integration setup (Calendly + Cal.com)
8. CRM integration setup (HubSpot, Pipedrive, GoHighLevel)
9. Configuration reference (full config schema)
10. Monitoring & troubleshooting
11. API reference (Admin endpoints)

### Phase 7 Deliverables

| Deliverable | Verification |
|-------------|-------------|
| E2E test: full flow | Green, covers webhook → booking → reminder → completion |
| Error scenario tests | 12+ scenarios, all handled gracefully |
| Load test: 50 concurrent | No errors, p95 < 5s |
| Security review | All checkpoints pass |
| README.md | Complete documentation |

---

## Phase 8: Deploy First Client (Day 8-9)

**Goal**: Production deployment, first client onboarded, first 20 leads processed.

### Task 8.1: Production Infrastructure

**Deployment target**: Docker on VPS (Hetzner) or Railway

```yaml
# docker-compose.prod.yml
services:
  agent:
    build: .
    ports: ["3000:3000"]
    env_file: ./config/.env.production
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3000/health"]
      interval: 30s
      timeout: 10s
      retries: 3
    deploy:
      resources:
        limits:
          memory: 512M

  redis:
    image: redis:7-alpine
    command: redis-server --appendonly yes --maxmemory 256mb --maxmemory-policy allkeys-lru
    volumes:
      - redis_data:/data
    restart: unless-stopped

volumes:
  redis_data:
```

### Task 8.2: Health Check Endpoint

**File**: `src/index.js` (ADD)

```javascript
app.get('/health', async (req, res) => {
  const checks = {
    redis: false,
    supabase: false,
    uptime: process.uptime()
  };

  try {
    await redis.ping();
    checks.redis = true;
  } catch (e) { /* logged */ }

  try {
    await supabase.from('tenants').select('count').limit(1);
    checks.supabase = true;
  } catch (e) { /* logged */ }

  const healthy = checks.redis && checks.supabase;
  res.status(healthy ? 200 : 503).json(checks);
});
```

### Task 8.3: First Client Onboarding Checklist

1. Create tenant via Admin API with full config
2. Configure webhook URLs in:
   - WhatsApp Business API (Meta/360dialog)
   - Twilio (if SMS)
   - Facebook Lead Ads
   - Landing page form provider
3. Set up calendar integration:
   - Generate Calendly/Cal.com API key
   - Configure event type URI
   - Set timezone and business hours
4. Set up CRM integration:
   - Generate GHL/HubSpot/Pipedrive API key
   - Map custom fields
   - Create pipeline stages
5. Configure reminders:
   - Pre-approve WhatsApp message templates (24h, 1h)
   - Test reminder delivery
6. Test end-to-end:
   - Send test lead via each configured source
   - Verify qualification flow
   - Verify booking flow
   - Verify CRM sync
   - Verify alerts

### Task 8.4: Monitoring Setup

- Structured JSON logging with tenant_id, lead_phone (masked), event_type
- Key metrics to track:
  - `setter.response_time` — time from webhook to response sent
  - `setter.qualification_completion` — % of conversations reaching SCORING
  - `setter.booking_rate` — % of HOT leads with booked appointments
  - `setter.reminder_delivery` — % of reminders sent on time
  - `setter.noshow_rate` — % of appointments marked no-show
- Error alerting: failed webhook processing, failed CRM syncs, failed reminders

### Task 8.5: Prompt Tuning

After first 20 leads:
- Review conversation transcripts in CRM
- Identify: awkward transitions, missed qualification signals, bad scoring
- Adjust: system prompt tone, question wording, scoring conditions
- A/B compare: booking rate before/after adjustments

### Phase 8 Deliverables

| Deliverable | Verification |
|-------------|-------------|
| Production Docker deployment | `docker-compose up` on VPS, health check returns 200 |
| First client onboarded | Tenant created, webhooks configured, test lead processed |
| First 20 real leads | Conversations complete, appointments booked, CRM synced |
| Prompt tuned | Scoring accuracy validated against real conversations |
| Monitoring live | Metrics flowing, error alerts configured |

---

## File-by-File Change Manifest

This is the complete list of every file that needs to be created or modified, organized by action type.

### Files to Copy As-Is from Speed-to-Lead

| File | Purpose |
|------|---------|
| `src/lib/supabase.js` | Supabase singleton client |
| `src/services/tenant-service.js` | Tenant registry + caching |
| `src/scoring/engine.js` | Lead scoring (HOT/WARM/COLD) |
| `src/integrations/messaging/whatsapp.js` | WhatsApp 360dialog/Meta |
| `src/integrations/messaging/twilio.js` | Twilio SMS/MMS |
| `src/integrations/crm/hubspot.js` | HubSpot CRM |
| `src/integrations/crm/pipedrive.js` | Pipedrive CRM |
| `src/prompts/consulting.js` | Consulting industry prompt |
| `.eslintrc.json` | ESLint config |
| `.gitignore` | Git ignore patterns |
| `.github/workflows/ci.yml` | CI pipeline |
| `Dockerfile` | Container build |
| `railway.json` | Railway deploy config |

### Files to Copy and Modify

| File | Changes Needed |
|------|---------------|
| `src/index.js` | Add booking sync, reminder scheduling, no-show wiring, GHL sync, health endpoint, worker lifecycle, remove n8n references |
| `src/services/tenant-services-factory.js` | Add BookingManager, ReminderEngine, NurtureEngine, NoShowHandler, GHL client |
| `src/workflows/conversation-state.js` | Add REMINDER + RESCHEDULED states, appointment fields, nurture fields |
| `src/workflows/qualification-engine.js` | Add active booking flow (slot presentation, selection parsing, booking creation), nurture start, no-show rescheduling |
| `src/workflows/alerts.js` | Add booking alert, no-show alert, weekly summary, enhanced daily summary |
| `src/integrations/calendar/calcom.js` | Add cancelBooking(), rescheduleBooking(), formatSlotsForPresentation() |
| `src/prompts/index.js` | Update registry for setter industries (coaching, agency, high_ticket) |
| `src/routes/admin.js` | Add appointment, nurture, reminder, leads stat endpoints |
| `config/.env.example` | Add GHL, Calendly, reminder, nurture vars |
| `docker-compose.yml` | Remove n8n service |
| `package.json` | Rebrand, update metadata |

### Files to Create (New)

| File | Purpose |
|------|---------|
| `src/integrations/calendar/calendly.js` | Calendly API client |
| `src/integrations/calendar/booking-manager.js` | Calendar provider abstraction |
| `src/integrations/crm/gohighlevel.js` | GoHighLevel CRM client |
| `src/workflows/reminder-engine.js` | Scheduled reminder worker |
| `src/workflows/nurture-engine.js` | Timed nurture sequence worker |
| `src/workflows/noshow-handler.js` | No-show detection + re-engagement |
| `src/prompts/coaching.js` | Business coach prompts |
| `src/prompts/agency.js` | Agency owner prompts |
| `src/prompts/high_ticket.js` | Generic high-ticket prompts |
| `supabase/migrations/002_setter_agent.sql` | appointments + nurture_entries tables |
| `config/client-config.example.json` | Full setter config schema |
| `tests/booking-manager.test.js` | Booking flow tests |
| `tests/calendly.test.js` | Calendly integration tests |
| `tests/reminder-engine.test.js` | Reminder worker tests |
| `tests/nurture-engine.test.js` | Nurture worker tests |
| `tests/noshow-handler.test.js` | No-show handler tests |
| `tests/gohighlevel.test.js` | GHL CRM tests |
| `tests/e2e-full-flow.test.js` | End-to-end lifecycle test |
| `tests/error-scenarios.test.js` | Degraded condition tests |
| `scripts/load-test.js` | Concurrent conversation simulator |
| `README.md` | Full documentation |

### Files to Delete (from STL copy)

| File | Reason |
|------|--------|
| `src/prompts/dental.js` | Not in setter target market (optional: keep for backward compat) |
| `src/prompts/real_estate.js` | Not in setter target market |
| `src/prompts/insurance.js` | Not in setter target market |
| `src/prompts/home_services.js` | Not in setter target market |
| `PLAN.md` | STL-specific document |
| `IMPLEMENTATION_PLAN.md` | STL-specific document |
| `SCALABILITY_ANALYSIS.md` | STL-specific document |
| Any `Zone.Identifier` files | Windows artifacts |

---

## Risk Register & Mitigations

| # | Risk | Impact | Probability | Mitigation |
|---|------|--------|-------------|-----------|
| 1 | Calendly API doesn't support direct booking on standard plans | Booking flow breaks | Medium | Fallback to one-time scheduling links; Cal.com has full booking API |
| 2 | Calendar API rate limits (Calendly: 1000/day, Cal.com: varies) | Delayed bookings | Low | Cache availability for 5 min; batch requests; alert on 80% usage |
| 3 | WhatsApp message template approval delays | Can't send reminders | Medium | Pre-approve templates during onboarding; use free-form messages within 24h window |
| 4 | GPT-4o Mini hallucinates slot selections | Wrong time booked | Low | Validate parsed slot against actual available slots; confirm before booking |
| 5 | Timezone mismatches | Wrong appointment times | Medium | All times stored as UTC; all display conversions use tenant timezone config |
| 6 | GoHighLevel API instability | CRM sync failures | Medium | Retry queue with exponential backoff; alert on 3 consecutive failures |
| 7 | Redis data loss (no persistence) | Lost reminders/nurture | Low | Redis AOF persistence enabled; critical data also in Supabase |
| 8 | Concurrent messages cause race conditions | Duplicate bookings | Low | Redis distributed locks on conversation; idempotent booking operations |
| 9 | Lead responds hours after last message | Context lost | Low | Redis TTL 7 days; conversation archived to Supabase; graceful timeout handling |
| 10 | Prompt injection via user messages | Agent misbehaves | Low | Sanitize inputs; system prompt guardrails; never expose internal instructions |

---

## Definition of Done

A phase is complete when:

1. All code files listed in the phase are created/modified
2. All unit tests pass (`npm test`)
3. Linting passes (`npm run lint`)
4. The server starts without errors (`npm run dev`)
5. Integration with dependent phases works (e.g., booking → reminders)
6. No regressions in existing functionality

The project is complete when:

1. All 8 phases are done
2. E2E test passes: webhook → qualification → booking → reminder → completion
3. Load test passes: 50 concurrent conversations without errors
4. First client is onboarded and processing real leads
5. CRM sync is verified with real data
6. Reminders are sending at correct times
7. No-show detection works
8. Business owner receiving alerts and daily summaries
9. Documentation is complete and accurate
10. All tests pass in CI pipeline

---

## Timeline Summary

| Phase | Duration | Key Deliverable |
|-------|----------|----------------|
| 1. Fork & Foundation | Day 1 | Bootable server with setter scaffolding |
| 2. Active Booking | Day 2-3 | HOT lead → slot presentation → booking → confirmation |
| 3. Reminders & No-Shows | Day 3-4 | Scheduled reminders + no-show re-engagement |
| 4. Nurture Engine | Day 4-5 | Timed sequences for warm leads |
| 5. GoHighLevel CRM | Day 5-6 | Full GHL integration |
| 6. Alerts & Reporting | Day 6-7 | Booking/no-show alerts + weekly summary |
| 7. Testing & Hardening | Day 7-8 | E2E tests, load tests, security, docs |
| 8. Deploy First Client | Day 8-9 | Production deployment + first real leads |

**Total estimated effort**: 8-9 working days for a single developer with full context of both codebases.
