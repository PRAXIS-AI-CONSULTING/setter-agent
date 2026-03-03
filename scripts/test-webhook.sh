#!/bin/bash

# Test webhook script for Speed-to-Lead Agent
# Usage: ./scripts/test-webhook.sh [source] [phone]

SOURCE=${1:-"landing_page"}
PHONE=${2:-"+56912345678"}
WEBHOOK_URL=${WEBHOOK_URL:-"http://localhost:3000"}
WEBHOOK_SECRET=${WEBHOOK_SECRET:-"your-webhook-secret"}

echo "🚀 Testing Speed-to-Lead Agent Webhook"
echo "======================================="
echo "Source: $SOURCE"
echo "Phone: $PHONE"
echo "URL: $WEBHOOK_URL"
echo ""

case $SOURCE in
  "landing_page"|"form")
    echo "📝 Sending landing page form submission..."
    curl -X POST "$WEBHOOK_URL/webhook/form" \
      -H "Content-Type: application/json" \
      -H "x-webhook-secret: $WEBHOOK_SECRET" \
      -d '{
        "name": "Juan Pérez",
        "first_name": "Juan",
        "last_name": "Pérez",
        "email": "juan.perez@example.com",
        "phone": "'"$PHONE"'",
        "form_id": "test_form_001",
        "utm_source": "google",
        "utm_campaign": "test_campaign"
      }'
    ;;
    
  "twilio")
    echo "📲 Sending Twilio inbound SMS..."
    curl -X POST "$WEBHOOK_URL/webhook/twilio" \
      -H "Content-Type: application/x-www-form-urlencoded" \
      -d "MessageSid=test_twilio_sms_123" \
      -d "From=$PHONE" \
      -d "To=+15550001111" \
      -d "Body=Hola, me interesa agendar una cita"
    ;;

  "calendly")
    echo "🗓️ Sending Calendly-style webhook..."
    curl -X POST "$WEBHOOK_URL/webhook/calendly" \
      -H "Content-Type: application/json" \
      -d '{
        "event": "invitee.created",
        "payload": {
          "invitee": {
            "name": "Juan Test",
            "email": "juan.perez@example.com",
            "questions_and_answers": [
              { "question": "phone", "answer": "'"$PHONE"'" }
            ]
          },
          "scheduled_event": {
            "id": "evt_'"$(date +%s)"'",
            "start_time": "2026-02-22T10:00:00.000Z"
          },
          "event_type": {
            "name": "Consulta inicial"
          }
        }
      }'
    ;;
  "calcom")
    echo "🗓️ Sending Cal.com-style webhook..."
    curl -X POST "$WEBHOOK_URL/webhook/calcom" \
      -H "Content-Type: application/json" \
      -d '{
        "triggerEvent": "booking.created",
        "booking": {
          "id": "booking_'"$(date +%s)"'",
          "start": "2026-02-22T10:00:00.000Z",
          "title": "Consulta inicial"
        },
        "user": {
          "name": "Juan Test",
          "email": "juan.perez@example.com",
          "phone": "'"$PHONE"'"
        }
      }'
    ;;
    
  "whatsapp")
    echo "💬 Sending WhatsApp message..."
    curl -X POST "$WEBHOOK_URL/webhook/whatsapp" \
      -H "Content-Type: application/json" \
      -d '{
        "entry": [{
          "changes": [{
            "value": {
              "messages": [{
                "id": "wamid.test123",
                "from": "'"${PHONE//+/}"'",
                "timestamp": "'"$(date +%s)"'",
                "type": "text",
                "text": {
                  "body": "Hola, estoy interesado en sus servicios"
                }
              }],
              "contacts": [{
                "profile": {
                  "name": "Juan Test"
                },
                "wa_id": "'"${PHONE//+/}"'"
              }]
            }
          }]
        }]
      }'
    ;;
    
  "facebook")
    echo "📘 Sending Facebook Lead Ads webhook..."
    curl -X POST "$WEBHOOK_URL/webhook/facebook" \
      -H "Content-Type: application/json" \
      -d '{
        "entry": [{
          "changes": [{
            "value": {
              "leadgen_id": "test_lead_'"$(date +%s)"'",
              "form_id": "fb_form_001",
              "field_data": [
                {"name": "full_name", "values": ["Juan Test"]},
                {"name": "first_name", "values": ["Juan"]},
                {"name": "last_name", "values": ["Test"]},
                {"name": "email", "values": ["juan@test.com"]},
                {"name": "phone_number", "values": ["'"$PHONE"'"]}
              ]
            }
          }]
        }]
      }'
    ;;
    
  *)
    echo "❌ Unknown source: $SOURCE"
    echo "Usage: ./test-webhook.sh [landing_page|twilio|calendly|whatsapp|facebook|calcom] [phone]"
    exit 1
    ;;
esac

echo ""
echo ""
echo "✅ Webhook sent! Check server logs for response."
