# Setter Agent

Multi-tenant AI appointment setter for WhatsApp/SMS/Facebook/Form lead intake.

It qualifies inbound leads, actively presents available calendar slots, books appointments, schedules reminders, handles no-shows with rescheduling, runs nurture sequences, syncs to CRM (HubSpot/Pipedrive/GoHighLevel), and sends owner alerts.

## Architecture

```text
Inbound Webhooks (WhatsApp/Twilio/Facebook/Form)
  -> Tenant Resolver + Service Factory
  -> Qualification Engine (state machine)
  -> Score (HOT/WARM/COLD)
     HOT  -> Booking Manager (Calendly/Cal.com) -> Appointments
     WARM -> Nurture Engine (Redis sorted set + Supabase)
     COLD -> Park / optional nurture

Booked Appointment
  -> Reminder Engine (24h/1h/15min)
  -> CRM Booking Sync
  -> Booking Alert

Appointment Lifecycle
  -> Calendar Webhooks
  -> Completion / Cancellation / No-show Handler
  -> Re-engagement + Reschedule

Admin API
  -> Tenant CRUD
  -> Stats (appointments, nurture, reminders, leads)
```

## Quick Start

1. Install dependencies:

```bash
npm install
```

2. Create runtime config:

```bash
cp config/.env.example config/.env
cp config/client-config.example.json config/client-config.json
```

3. Start locally:

```bash
docker-compose up --build
```

4. Verify health:

```bash
curl http://localhost:3000/health
```

## Environment Variables

Use `config/.env.example` as source of truth. Key groups:

- OpenAI: `OPENAI_API_KEY`, `OPENAI_MODEL`
- Messaging: WhatsApp + Twilio credentials
- Calendar: `CALENDLY_*`, `CALCOM_*`
- CRM: `HUBSPOT_*`, `PIPEDRIVE_*`, `GHL_*`
- Infra: `REDIS_URL`, `PORT`, `ADMIN_API_KEY`
- Workers: `REMINDER_POLL_INTERVAL_MS`, `NURTURE_POLL_INTERVAL_MS`, `NOSHOW_POLL_INTERVAL_MS`

## Tenant Onboarding (Admin API)

All admin endpoints require `X-Admin-Key: <ADMIN_API_KEY>`.

### Create Tenant

```bash
curl -X POST http://localhost:3000/admin/tenants \
  -H 'Content-Type: application/json' \
  -H 'X-Admin-Key: your-admin-api-key' \
  -d '{"slug":"growth-academy","name":"Growth Academy","config":{},"secrets":{}}'
```

### Tenant Metrics

- `GET /admin/tenants/:id/stats`
- `GET /admin/tenants/:id/appointments`
- `GET /admin/tenants/:id/nurture`
- `GET /admin/tenants/:id/reminders`
- `GET /admin/tenants/:id/leads`

## Webhooks

Scoped webhook URLs:

- `POST /webhook/:tenantSlug/whatsapp`
- `POST /webhook/:tenantSlug/twilio`
- `POST /webhook/:tenantSlug/facebook`
- `POST /webhook/:tenantSlug/form`
- `POST /webhook/:tenantSlug/calendly`
- `POST /webhook/:tenantSlug/calcom`

## Calendar Setup

### Calendly

- Configure `CALENDLY_API_KEY`
- Configure `CALENDLY_EVENT_TYPE_URI`
- Optional signature key: `CALENDLY_WEBHOOK_SIGNING_KEY`

### Cal.com

- Configure `CALCOM_API_KEY`
- Configure `CALCOM_EVENT_TYPE_ID`
- Optional signature secret: `CALCOM_WEBHOOK_SECRET`

## CRM Setup

Set `config.crm.provider` per tenant:

- `hubspot`
- `pipedrive`
- `gohighlevel`

Booking and scoring events are synced and tagged by provider-specific mappings in tenant config.

## Worker Engines

- Reminder Engine: Redis sorted set (`stl:{tenantId}:reminders`)
- Nurture Engine: Redis sorted set (`stl:{tenantId}:nurture`)
- No-show Handler: periodic appointment scan + re-engagement flow

Workers start automatically per active tenant and stop on shutdown.

## Testing

Run all tests:

```bash
npm test
```

Run lint:

```bash
npm run lint
```

Run load simulation:

```bash
node scripts/load-test.js
```

## Production Deployment

Use `docker-compose.prod.yml`:

```bash
docker-compose -f docker-compose.prod.yml up -d --build
```

Validate:

```bash
curl http://localhost:3000/health
```

## Troubleshooting

- Health returns 503: verify Redis and Supabase credentials.
- Booking falls back to link: check calendar provider credentials and event type settings.
- CRM sync errors: verify provider API key and field mappings.
- Missing reminders/nurture: confirm worker interval env vars and Redis connectivity.
