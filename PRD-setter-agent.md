# PRD: Setter / Appointment Booking Agent

> **Historical context only.** This PRD captures an earlier broad setter vision and legacy wedge/provider language. The live M001 packaging/support contract is [`INDUSTRY_PROFILES.md`](INDUSTRY_PROFILES.md), and the concrete onboarding shape lives in `docs/internal/payloads/*.json`.

**Product**: Setter Agent (AI Appointment Setter)
**Price Point**: $2,000 – $3,500 / mo
**Replaces**: Human setters ($3–5K/mo + commission)
**Target Buyers**: Business coaches, consultants, agency owners
**Reference Codebase**: `speed-to-lead-agent` (multi-tenant Node.js + Express + Redis + Supabase)

---

## 1. Problem Statement

Human setters cost $3–5K/month plus commission, still miss inbound leads, have inconsistent qualification, take days off, and require management overhead. Response time degrades outside business hours. Leads go cold. Revenue leaks.

The Setter Agent eliminates this by qualifying inbound prospects via conversational AI, booking calendar appointments, sending reminders, and logging everything to CRM — 24/7, no commissions, under 60 seconds response time.

---

## 2. Core Value Proposition

- Zero commission structure (flat monthly fee)
- Sub-60-second response to every inbound lead
- 24/7 availability — no sick days, no time zones
- Consistent qualification criteria every time
- Automated appointment reminders reduce no-shows
- Full CRM logging with conversation transcripts

---

## 3. Target Buyer Profile

**Primary**: Business coaches, consultants, agency owners

**Characteristics**:
- Running paid traffic (Facebook Ads, Google Ads, Instagram) to generate inbound leads
- Currently paying a human setter $3–5K/mo + 5–15% commission per booked call
- Selling high-ticket services ($2K–$50K engagements)
- Lead volume: 50–500 inbound leads/month
- Pain: leads fall through the cracks, response time is slow, setter quality is inconsistent
- Tech stack: Calendly/Cal.com, HubSpot/GoHighLevel/Pipedrive, WhatsApp/SMS/Instagram DMs

**Secondary**: Info product creators, course sellers, real estate teams, high-ticket service providers

---

## 4. User Stories

### 4.1 Prospect Journey (Lead)
1. Lead submits a form / sends a WhatsApp message / DMs on Instagram / replies to an ad
2. Within 60 seconds, receives a personalized greeting and first qualifying question
3. Answers 3–5 qualification questions via natural conversation
4. If qualified (HOT): receives a calendar link and is guided to book
5. If warm: enters nurture sequence with value-add content
6. If cold: politely parked with option to re-engage
7. Receives appointment reminder 24h and 1h before booked call
8. Post-appointment: receives follow-up message

### 4.2 Buyer Journey (Client / Business Owner)
1. Onboarded via Admin API — config, API keys, calendar link, CRM credentials
2. Receives hot lead alerts (WhatsApp + email) with lead summary
3. Views daily summary report (leads processed, booked, scored)
4. Sees all leads and conversations synced to their CRM
5. Can adjust qualification questions, scoring criteria, and booking rules via config

---

## 5. Functional Requirements

### 5.1 Inbound Lead Capture

Capture leads from multiple sources into a unified processing pipeline.

| Source | Integration Method | Priority |
|--------|-------------------|----------|
| WhatsApp Business API | Webhook (360dialog / Meta Cloud API) | P0 — Ship |
| SMS (Twilio) | Webhook | P0 — Ship |
| Facebook Lead Ads | Webhook | P0 — Ship |
| Landing Page Forms | Webhook (Typeform, Tally, Webflow, custom) | P0 — Ship |
| Instagram DMs | Meta Graph API | P1 — Next |
| Google Ads Lead Forms | Webhook | P2 — Later |
| Email inbound | IMAP polling or webhook (SendGrid) | P2 — Later |

**Reuse from Speed-to-Lead**: Express webhook routes, tenant-scoped routing (`/webhook/:tenantSlug/:source`), signature verification (Meta, Twilio), event deduplication, Facebook lead parsing.

### 5.2 AI Qualification Engine

Conversational AI that qualifies leads through natural dialogue, not a rigid form.

**State Machine** (reuse `conversation-state.js` pattern):

```
INIT → QUALIFYING → SCORING → BOOKING → REMINDER → COMPLETE
                                ↓           ↑
                             NURTURE     RESCHEDULED
                                ↓
                             PARKED
                                ↓
                            ABANDONED (timeout)
```

**New states vs Speed-to-Lead**: `REMINDER`, `RESCHEDULED`

**Qualification Flow**:
1. Greeting — personalized based on lead source and available data (name, ad context)
2. Ask 3–5 configurable qualifying questions, one at a time, conversational tone
3. Extract structured data from free-text responses via GPT-4o Mini
4. Score lead based on configurable criteria
5. Route based on score

**Configurable Qualification Questions** (per client, per industry):

Example for business coaches:
```json
{
  "qualification_questions": [
    {
      "field": "current_revenue",
      "text": "What's your current monthly revenue?",
      "type": "range",
      "scoring_weight": "high"
    },
    {
      "field": "main_challenge",
      "text": "What's the biggest challenge you're facing in your business right now?",
      "type": "open",
      "scoring_weight": "medium"
    },
    {
      "field": "timeline",
      "text": "How soon are you looking to start working with a coach?",
      "type": "timeline",
      "scoring_weight": "high"
    },
    {
      "field": "investment_readiness",
      "text": "Are you in a position to invest in coaching right now if it's the right fit?",
      "type": "boolean",
      "scoring_weight": "critical"
    }
  ]
}
```

**Data Extraction**: Reuse `extractQualificationData()` from qualification-engine.js — GPT call with structured output to map free-text answers to typed fields.

**Conversation Guardrails**:
- Max 5 qualification questions before forcing a score
- 15-minute inactivity timeout → follow-up nudge
- 24-hour abandonment timeout → mark ABANDONED, trigger re-engagement
- Handle off-topic messages gracefully (redirect to qualification)
- Never reveal pricing or sales details — agent is a setter, not a closer
- Language: configurable per client (default: match lead's language)

### 5.3 Lead Scoring Engine

Reuse `src/scoring/engine.js` with expanded scoring logic for the setter use case.

**Score Tiers**:

| Score | Criteria (configurable) | Action |
|-------|------------------------|--------|
| HOT | Timeline < 30d + budget confirmed + decision-maker | Immediate booking offer |
| WARM | Interest confirmed but missing budget/timeline signal | Nurture sequence → re-qualify in 3–7 days |
| COLD | No urgency, no budget, wrong fit | Tag in CRM, monthly re-engagement |

**Scoring Logic**: Configurable per client via `scoring` config in tenant config (same pattern as Speed-to-Lead). Supports `matchType: "any"` and `"all"` with weighted conditions.

### 5.4 Calendar Booking

This is the core differentiator vs Speed-to-Lead. The setter agent doesn't just offer a link — it actively books the appointment.

**Calendar Integrations**:

| Provider | Integration | Priority |
|----------|------------|----------|
| Calendly | API v2 (check availability + create invitee) | P0 |
| Cal.com | API (get availability + create booking) | P0 |
| Google Calendar | Google Calendar API (direct) | P1 |
| GoHighLevel Calendar | GHL API | P1 |

**Booking Flow**:
1. Lead scored HOT → agent presents available time slots (not just a link)
2. Agent fetches real-time availability from calendar API
3. Presents 3–5 slots in conversational format: _"I have openings tomorrow at 10am, 2pm, or Thursday at 11am. Which works best for you?"_
4. Lead picks a slot via text response
5. Agent parses selection, confirms details, creates booking via API
6. Sends confirmation message with meeting link (Zoom/Google Meet)
7. Creates calendar event with lead details in the description

**Why this matters**: Sending a Calendly link converts at ~15–25%. An agent that presents slots and books directly converts at ~40–60%. This is the revenue-impacting differentiator.

**Booking Config** (per client):
```json
{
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
    "buffer_minutes": 15
  }
}
```

**Reuse from Speed-to-Lead**: Cal.com client (`src/integrations/calendar/calcom.js`). Calendly webhook handling. Extend both with availability fetching and booking creation.

### 5.5 Appointment Reminders

New capability not present in Speed-to-Lead.

**Reminder Schedule** (configurable per client):
- 24 hours before → WhatsApp/SMS: _"Quick reminder: you have a call with {{company}} tomorrow at {{time}}. Here's your link: {{meeting_link}}"_
- 1 hour before → WhatsApp/SMS: _"Your call with {{company}} starts in 1 hour. See you at {{time}}! Link: {{meeting_link}}"_
- 15 minutes before (optional) → WhatsApp/SMS: _"Starting in 15 min. Click to join: {{meeting_link}}"_

**Reminder Engine Architecture**:
- On booking confirmation, schedule reminder jobs in Redis (sorted set by execution timestamp)
- Background worker polls Redis sorted set every 60 seconds
- On trigger, send reminder via the same messaging channel used for qualification
- Track delivery status
- If appointment is cancelled/rescheduled, remove pending reminders

**Data Model** (Redis):
```
Key: stl:{tenantId}:reminders (sorted set)
Score: Unix timestamp of reminder send time
Member: JSON { phone, tenantId, appointmentId, reminderType, messageTemplate, meetingLink }
```

**Cancellation/Rescheduling**:
- Listen for Calendly/Cal.com cancellation webhooks
- Remove associated reminders from Redis
- Send cancellation acknowledgment to lead
- If rescheduled, create new reminder set

### 5.6 CRM Integration

Reuse Speed-to-Lead CRM sync with expanded field mapping for the setter context.

**Supported CRMs**:

| CRM | Status | Notes |
|-----|--------|-------|
| HubSpot | P0 — Reuse existing | Extend contact properties |
| Pipedrive | P0 — Reuse existing | Extend person/deal fields |
| GoHighLevel | P1 — New build | Primary CRM for coaches/agencies |
| Google Sheets | P2 — Lightweight option | For low-tech clients |

**CRM Sync Actions**:
1. On first message: Create/update contact with source, lead data, phone, name
2. On qualification complete: Update contact with qualification answers, score, summary
3. On booking: Update contact with appointment date/time, meeting link, deal stage
4. On reminder sent: Log activity
5. On no-show: Update deal stage, trigger re-engagement tag
6. On completion: Full conversation transcript as CRM note

**GoHighLevel Integration** (new):
This is the #1 CRM for coaches and agency owners. Must support:
- Contact create/update via API
- Opportunity (deal) create/update
- Tag management (HOT, WARM, COLD, BOOKED, NO_SHOW)
- Note/activity logging
- Webhook for contact updates (two-way sync)

**Field Mapping Config** (per client, per CRM):
```json
{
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
  }
}
```

### 5.7 Notifications & Alerts

Reuse Speed-to-Lead alerts system (`src/workflows/alerts.js`) with additions.

**Real-time Alerts** (to business owner):
- HOT lead detected → WhatsApp + email with lead summary, score, qualification answers
- Appointment booked → WhatsApp + email with lead details, appointment time, meeting link
- No-show detected → WhatsApp + email with re-engagement suggestion

**Daily Summary Report** (email):
- Total leads received (by source)
- Score breakdown (HOT / WARM / COLD)
- Appointments booked today
- Appointments completed today
- No-shows today
- Average response time
- Conversion rate (lead → booked)

**Weekly Summary Report** (email):
- Week-over-week trends
- Top lead sources by booking rate
- Qualification drop-off analysis

### 5.8 No-Show Handling

New capability.

**Detection**:
- Listen for calendar webhooks: if appointment time passes without a "completed" status update, mark as no-show
- Configurable grace period (default: 15 minutes after appointment time)

**Re-engagement Flow**:
1. 30 minutes after missed appointment: _"Hey {{name}}, looks like we missed you today. No worries — want to reschedule? Here are some times that work: ..."_
2. Fetch fresh availability, present slots
3. If no response in 24h: second attempt
4. If no response in 48h: tag as NO_SHOW in CRM, move to nurture

### 5.9 Nurture Sequences

Warm leads that don't qualify for immediate booking enter a timed nurture sequence.

**Nurture Engine**:
- Configurable message sequence with delays (Day 1, Day 3, Day 7)
- Messages are value-add content, not hard sells
- After nurture sequence completes, attempt re-qualification
- If re-qualified as HOT → booking flow
- If still warm/cold → park, monthly check-in

**Implementation**: Redis sorted set (same pattern as reminders). Each nurture step is a scheduled job.

**Nurture Config**:
```json
{
  "nurture": {
    "enabled": true,
    "sequences": {
      "warm": [
        { "delay_hours": 24, "message": "Hey {{name}}, just wanted to share a quick tip about {{topic}}..." },
        { "delay_hours": 72, "message": "A lot of our clients were in a similar spot before they started. Here's what changed for them: ..." },
        { "delay_hours": 168, "message": "{{name}}, I'd love to see if now is a better time to chat. Want to hop on a quick call? Here are some times: ..." }
      ]
    },
    "requalify_after_sequence": true
  }
}
```

---

## 6. Non-Functional Requirements

### 6.1 Performance
- First response: < 60 seconds from lead capture
- Calendar availability fetch: < 3 seconds
- Booking creation: < 5 seconds
- Reminder delivery: within ±60 seconds of scheduled time

### 6.2 Reliability
- 99.5% uptime target
- No dropped webhooks (acknowledge fast, process async)
- Redis persistence (AOF) for conversation state and scheduled jobs
- Supabase for durable archival beyond Redis 7-day TTL
- Graceful degradation: if calendar API is down, fall back to sending booking link

### 6.3 Observability
- Structured logging (JSON) with tenant ID, lead phone (masked), event type
- Key metrics: response time, qualification completion rate, booking rate, no-show rate
- Error alerting: failed webhook processing, failed CRM syncs, failed reminder delivery
- Daily health check endpoint

### 6.4 Security
- Webhook signature verification (Meta HMAC, Twilio signature, shared secrets)
- Tenant secrets stored in Supabase (encrypted at rest)
- Admin API protected by `X-Admin-Key` header
- No PII in logs (phone numbers masked)
- Rate limiting on webhook endpoints

### 6.5 Multi-Tenancy
- Reuse Speed-to-Lead multi-tenant architecture (Supabase tenant registry, tenant-scoped Redis keys, TenantService + TenantServicesFactory)
- Webhook routing: `/webhook/:tenantSlug/:source`
- Admin API: `/admin/tenants` CRUD
- Per-tenant config, secrets, scoring rules, prompts, booking settings

---

## 7. Technical Architecture

### 7.1 Stack (Inherited from Speed-to-Lead)

| Component | Technology | Notes |
|-----------|-----------|-------|
| Runtime | Node.js 18+ | Same as STL |
| Framework | Express | Same as STL |
| AI | OpenAI GPT-4o Mini | Same as STL, via `openai` SDK |
| State | Redis (ioredis) | Conversations, reminders, nurture schedules |
| Persistence | Supabase (PostgreSQL) | Tenant registry, conversation archive, lead records |
| Messaging | WhatsApp (360dialog), Twilio SMS | Reuse existing clients |
| CRM | HubSpot, Pipedrive | Reuse existing clients |
| CRM (new) | GoHighLevel | New integration |
| Calendar | Calendly, Cal.com | Extend existing with availability + booking |
| Email | Nodemailer | Reuse for alerts + reminders |
| Deployment | Docker + VPS (Hetzner) or Railway | Same as STL |
| CI | Jest + ESLint + Prettier + Sentinel gate | Same as STL |

### 7.2 New Modules (vs Speed-to-Lead)

```
setter-agent/
├── src/
│   ├── index.js                          # Reuse STL structure, add reminder worker
│   ├── lib/
│   │   └── supabase.js                   # Reuse from STL
│   ├── services/
│   │   ├── tenant-service.js             # Reuse from STL
│   │   └── tenant-services-factory.js    # Extend: add GHL, reminder service
│   ├── workflows/
│   │   ├── conversation-state.js         # Reuse, add REMINDER/RESCHEDULED states
│   │   ├── qualification-engine.js       # Extend: slot presentation, active booking
│   │   ├── alerts.js                     # Reuse, add booking + no-show alerts
│   │   ├── reminder-engine.js            # NEW: scheduled reminder worker
│   │   ├── nurture-engine.js             # NEW: timed nurture sequence worker
│   │   └── noshow-handler.js             # NEW: no-show detection + re-engagement
│   ├── integrations/
│   │   ├── messaging/
│   │   │   ├── whatsapp.js               # Reuse from STL
│   │   │   └── twilio.js                 # Reuse from STL
│   │   ├── crm/
│   │   │   ├── hubspot.js                # Reuse from STL
│   │   │   ├── pipedrive.js              # Reuse from STL
│   │   │   └── gohighlevel.js            # NEW
│   │   └── calendar/
│   │       ├── calcom.js                 # Extend: availability + booking
│   │       ├── calendly.js               # Extend: availability + booking
│   │       └── booking-manager.js        # NEW: abstract booking across providers
│   ├── prompts/
│   │   ├── index.js                      # Extend with setter-specific industries
│   │   ├── coaching.js                   # NEW: business coaches
│   │   ├── consulting.js                 # Reuse STL consulting, adapt
│   │   ├── agency.js                     # NEW: agency owners
│   │   └── high_ticket.js               # NEW: generic high-ticket services
│   ├── scoring/
│   │   └── engine.js                     # Reuse from STL
│   └── routes/
│       └── admin.js                      # Reuse from STL, add reminder + nurture stats
├── config/
│   ├── .env.example
│   └── client-config.example.json        # Updated schema for setter context
├── supabase/
│   └── migrations/
│       └── 001_setter_agent.sql          # Extend STL schema: appointments, reminders
├── tests/
│   ├── qualification-engine.test.js
│   ├── booking-manager.test.js           # NEW
│   ├── reminder-engine.test.js           # NEW
│   ├── nurture-engine.test.js            # NEW
│   ├── noshow-handler.test.js            # NEW
│   └── gohighlevel.test.js              # NEW
├── docker-compose.yml
├── Dockerfile
├── package.json
└── README.md
```

### 7.3 New Database Tables

Extend STL Supabase schema:

```sql
-- Appointments
CREATE TABLE appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id),
  lead_phone TEXT NOT NULL,
  conversation_id TEXT REFERENCES conversations(id),
  calendar_provider TEXT NOT NULL,          -- calendly | calcom | google | gohighlevel
  external_booking_id TEXT,                 -- ID from calendar provider
  event_type TEXT,
  scheduled_at TIMESTAMPTZ NOT NULL,
  duration_minutes INTEGER DEFAULT 30,
  meeting_link TEXT,
  status TEXT DEFAULT 'scheduled',          -- scheduled | completed | no_show | cancelled | rescheduled
  reminder_24h_sent BOOLEAN DEFAULT false,
  reminder_1h_sent BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Nurture sequences
CREATE TABLE nurture_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id),
  lead_phone TEXT NOT NULL,
  sequence_type TEXT NOT NULL,              -- warm | cold | no_show
  current_step INTEGER DEFAULT 0,
  next_send_at TIMESTAMPTZ,
  status TEXT DEFAULT 'active',             -- active | completed | paused | cancelled
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX idx_appointments_tenant ON appointments(tenant_id);
CREATE INDEX idx_appointments_scheduled ON appointments(scheduled_at);
CREATE INDEX idx_appointments_status ON appointments(tenant_id, status);
CREATE INDEX idx_nurture_next_send ON nurture_entries(next_send_at) WHERE status = 'active';
```

### 7.4 Background Workers

Speed-to-Lead has no background workers (pure webhook-driven). The Setter Agent introduces two:

**Reminder Worker** (`reminder-engine.js`):
- Polls Redis sorted set `stl:{tenantId}:reminders` every 60 seconds
- Sends due reminders via tenant's messaging channel
- Updates `appointments.reminder_24h_sent` / `reminder_1h_sent`
- Runs in the same Node.js process (setInterval), not a separate service

**Nurture Worker** (`nurture-engine.js`):
- Polls Redis sorted set `stl:{tenantId}:nurture` every 300 seconds (5 min)
- Sends next nurture message in sequence
- Advances step counter
- On sequence completion, triggers re-qualification attempt
- Runs in the same Node.js process

**Why same process**: At 5–50 clients, a single Node.js process with setInterval workers is sufficient. The workers are I/O bound (Redis read + API call), not CPU bound. Separate worker processes add deployment complexity without benefit at this scale. If scale demands it later, extract to Bull/BullMQ queues.

---

## 8. Prompt Architecture

### 8.1 System Prompt Structure

Same template pattern as Speed-to-Lead (`src/prompts/`), with setter-specific directives.

**Core Setter Directives** (injected into all industry prompts):
```
You are {{agent_name}}, a friendly appointment setter for {{company_name}}.

YOUR ROLE:
- You qualify inbound leads and book appointments
- You are NOT a salesperson — never discuss pricing, packages, or close deals
- Your only goal is to determine if the lead is a good fit and get them on a call

RULES:
- Ask one question at a time
- Keep messages under 3 sentences
- Be conversational, not robotic
- If the lead asks about pricing: "Great question! That's exactly what the call is for — {{owner_name}} will walk you through everything based on your specific situation."
- If the lead asks something off-topic: acknowledge briefly, redirect to qualification
- Never make promises about outcomes
- Always be honest — if someone clearly isn't a fit, be respectful about it

BOOKING BEHAVIOR:
- When presenting time slots, be specific: "I have Tuesday at 10am, Wednesday at 2pm, or Thursday at 11am — which works best?"
- After booking, confirm all details and provide the meeting link
- Express enthusiasm about the upcoming call
```

### 8.2 Industry Prompts

**coaching.js** — Business coaches:
- Questions focus on: current revenue, team size, main challenge, timeline, investment readiness
- Warm/empathetic tone, coach-speak vocabulary
- HOT triggers: revenue > $10K/mo, timeline < 30 days, investment confirmed

**agency.js** — Agency owners:
- Questions focus on: agency type, current client count, revenue, biggest bottleneck, growth goal
- Professional tone, business-oriented
- HOT triggers: revenue > $15K/mo, clear growth goal, decision-maker

**high_ticket.js** — Generic high-ticket services:
- Flexible questions configurable per client
- Neutral professional tone
- Scoring based on client-defined criteria

---

## 9. Key Differences from Speed-to-Lead

| Capability | Speed-to-Lead | Setter Agent |
|-----------|---------------|--------------|
| Primary goal | Respond fast, qualify, hand off | Qualify AND book the appointment |
| Calendar interaction | Send link only | Fetch availability, present slots, create booking |
| Reminders | None | 24h + 1h + 15min before appointment |
| No-show handling | None | Detection + automated re-engagement |
| Nurture sequences | None | Timed multi-step sequences for warm leads |
| CRM depth | Create contact + tag | Contact + deal + stage + activities + tags |
| GoHighLevel | Not supported | P1 integration |
| Target industry | Dental, real estate, insurance | Coaches, consultants, agencies |
| Background workers | None (webhook-only) | Reminder + nurture pollers |

---

## 10. Implementation Plan

### Phase 1: Fork & Foundation (Day 1)
- Fork `speed-to-lead-agent` repo → `setter-agent`
- Remove n8n references (docker-compose, env, README)
- Update package.json metadata
- Add new conversation states (REMINDER, RESCHEDULED)
- Add Supabase migration for appointments + nurture tables
- Update client-config schema for setter context
- Write coaching.js and agency.js prompts

### Phase 2: Active Booking (Day 2-3)
- Extend Calendly integration: `getAvailability()`, `createBooking()`
- Extend Cal.com integration: `getAvailability()`, `createBooking()`
- Build `booking-manager.js` abstraction layer
- Update qualification-engine: slot presentation flow
- Update conversation-state: booking confirmation handling
- Tests for booking flow

### Phase 3: Reminders & No-Shows (Day 3-4)
- Build `reminder-engine.js` (Redis sorted set poller)
- Schedule reminders on booking confirmation
- Cancel reminders on booking cancellation
- Build `noshow-handler.js` (detection + re-engagement)
- Wire calendar cancellation/rescheduling webhooks
- Tests for reminder scheduling and no-show detection

### Phase 4: Nurture Engine (Day 4-5)
- Build `nurture-engine.js` (Redis sorted set poller)
- Configurable message sequences per score tier
- Re-qualification attempt after sequence completion
- Tests for nurture flow

### Phase 5: GoHighLevel CRM (Day 5-6)
- Build `gohighlevel.js` CRM client
- Contact CRUD, opportunity management, tag management, notes
- Wire into main webhook handlers alongside HubSpot/Pipedrive
- Tests for GHL integration

### Phase 6: Alerts & Reporting (Day 6-7)
- Extend alerts.js: booking alerts, no-show alerts
- Weekly summary report (in addition to daily)
- Booking rate and no-show rate metrics
- Admin API: appointment stats, nurture stats

### Phase 7: Testing & Hardening (Day 7-8)
- E2E test: full flow from webhook → qualification → booking → reminder → completion
- Load test: simulate 50 concurrent conversations
- Error scenarios: calendar API down, CRM sync failure, Redis connection loss
- Documentation: README, setup guide, client onboarding guide

### Phase 8: Deploy First Client (Day 8-9)
- Deploy to VPS (or Railway)
- Onboard first client via Admin API
- Monitor first 20 leads end-to-end
- Tune prompts based on real conversations
- Validate CRM sync, reminders, no-show handling

---

## 11. Metrics & Success Criteria

**Agent Performance**:
- First response time: < 60 seconds (p95)
- Qualification completion rate: > 70% of engaged leads
- Lead → Booked appointment rate: > 30% of HOT leads
- Reminder delivery rate: 100% of scheduled reminders
- No-show rate: < 20% (target, measured after 30 days)

**Business Metrics**:
- Cost to client: $2,000–$3,500/mo (vs $3–5K + commission)
- Client churn: < 10% monthly
- Time to onboard new client: < 2 hours
- Gross margin per client: > 70%

---

## 12. Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|-----------|
| Calendar API rate limits | Delayed booking | Cache availability for 5 min, batch requests |
| WhatsApp message template approval | Can't initiate reminders | Pre-approve reminder templates during onboarding |
| GPT hallucination in qualification | Wrong data extraction | Validate extracted data types, fallback to re-asking |
| Timezone mismatches | Wrong appointment times | All times stored as UTC, converted per tenant timezone |
| GoHighLevel API instability | CRM sync failures | Retry queue with exponential backoff, alert on 3 consecutive failures |
| Lead responds hours later | Context lost | Redis TTL 7 days + Supabase archival for conversation continuity |

---

## 13. Future Enhancements (Post-Launch)

- Voice AI integration (Bland.ai / Vapi) — call leads who don't respond to text
- Multi-language auto-detection and response
- A/B testing qualification flows
- Client-facing dashboard (React app reading from Supabase)
- Zapier/Make integration for custom workflows
- Payment collection for paid consultations
- AI-generated post-call summaries (from Zoom/Meet recordings)
