#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

BASE_URL="${WEBHOOK_URL:-http://localhost:3000}"
TENANT_SLUG=""
WEBHOOK_SECRET="${WEBHOOK_SECRET:-}"
PHONE="${PHONE:-+56912345678}"
LEAD_NAME="${LEAD_NAME:-Jamie Prospect}"
LEAD_EMAIL="${LEAD_EMAIL:-jamie@example.com}"
DRY_RUN=false

usage() {
  cat <<'EOF'
Sanctioned smoke helper for tenant-scoped form ingress.

Usage:
  bash scripts/test-webhook.sh --tenant <tenant-slug> [options]

Required:
  --tenant <slug>         Tenant slug used in POST /webhook/:tenantSlug/form

Options:
  --url <base-url>        Base runtime URL (default: WEBHOOK_URL or http://localhost:3000)
  --secret <secret>       Webhook secret header value (default: WEBHOOK_SECRET env)
  --phone <number>        Lead phone for the smoke payload
  --name <full-name>      Lead name for the smoke payload
  --email <email>         Lead email for the smoke payload
  --dry-run               Print the exact target and assertions without sending a request
  --help                  Show this help

Examples:
  bash scripts/test-webhook.sh --tenant acme-dental --secret local-form-secret
  WEBHOOK_URL=https://app.up.railway.app WEBHOOK_SECRET=*** \
    bash scripts/test-webhook.sh --tenant acme-dental --dry-run

Notes:
  - This helper exercises only the sanctioned tenant-scoped form ingress.
  - It never targets the legacy unscoped form alias.
  - It asserts HTTP 200, x-tenant-slug=<tenant>, and absence of x-legacy-route-mode.
EOF
}

fail() {
  echo "FAIL: $1" >&2
  exit 1
}

pass() {
  echo "PASS: $1"
}

print_target() {
  local target_url="$1"
  echo "== Tenant-scoped ingress smoke test =="
  echo "Target: POST ${target_url}"
  echo "Tenant: ${TENANT_SLUG}"
  echo "Assertions: status=200, x-tenant-slug=${TENANT_SLUG}, x-legacy-route-mode absent"
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --tenant)
      [[ $# -ge 2 ]] || fail "--tenant requires a value"
      TENANT_SLUG="$2"
      shift 2
      ;;
    --url)
      [[ $# -ge 2 ]] || fail "--url requires a value"
      BASE_URL="$2"
      shift 2
      ;;
    --secret)
      [[ $# -ge 2 ]] || fail "--secret requires a value"
      WEBHOOK_SECRET="$2"
      shift 2
      ;;
    --phone)
      [[ $# -ge 2 ]] || fail "--phone requires a value"
      PHONE="$2"
      shift 2
      ;;
    --name)
      [[ $# -ge 2 ]] || fail "--name requires a value"
      LEAD_NAME="$2"
      shift 2
      ;;
    --email)
      [[ $# -ge 2 ]] || fail "--email requires a value"
      LEAD_EMAIL="$2"
      shift 2
      ;;
    --dry-run)
      DRY_RUN=true
      shift
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    *)
      fail "Unknown argument: $1. Use --help for usage."
      ;;
  esac
done

[[ -n "$TENANT_SLUG" ]] || fail "Tenant slug is required. Use --tenant <slug> or --help."

TARGET_URL="${BASE_URL%/}/webhook/${TENANT_SLUG}/form"
print_target "$TARGET_URL"

if [[ "$DRY_RUN" == true ]]; then
  echo "Mode: dry-run (no request sent)"
  exit 0
fi

[[ -n "$WEBHOOK_SECRET" ]] || fail "Webhook secret is required. Pass --secret <value> or set WEBHOOK_SECRET."

payload_file="$(mktemp)"
headers_file="$(mktemp)"
body_file="$(mktemp)"
trap 'rm -f "$payload_file" "$headers_file" "$body_file"' EXIT

submitted_at="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
request_id="smoke-$(date +%s)"
first_name="${LEAD_NAME%% *}"
last_name=""
if [[ "$LEAD_NAME" == *" "* ]]; then
  last_name="${LEAD_NAME#* }"
fi

PAYLOAD_FILE="$payload_file" \
LEAD_NAME="$LEAD_NAME" \
FIRST_NAME="$first_name" \
LAST_NAME="$last_name" \
LEAD_EMAIL="$LEAD_EMAIL" \
PHONE="$PHONE" \
REQUEST_ID="$request_id" \
SUBMITTED_AT="$submitted_at" \
node <<'NODE'
const fs = require("fs");

const payload = {
  name: process.env.LEAD_NAME,
  first_name: process.env.FIRST_NAME,
  last_name: process.env.LAST_NAME,
  email: process.env.LEAD_EMAIL,
  phone: process.env.PHONE,
  form_id: process.env.REQUEST_ID,
  submitted_at: process.env.SUBMITTED_AT,
  utm_source: "smoke",
  utm_campaign: "tenant-scoped-ingress",
};

fs.writeFileSync(process.env.PAYLOAD_FILE, JSON.stringify(payload));
NODE

http_code="$(curl \
  --silent \
  --show-error \
  --output "$body_file" \
  --dump-header "$headers_file" \
  --write-out "%{http_code}" \
  -X POST "$TARGET_URL" \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: ${WEBHOOK_SECRET}" \
  --data-binary @"$payload_file"
)"

if [[ "$http_code" == "200" ]]; then
  pass "HTTP status is 200"
else
  echo "Observed HTTP status: ${http_code}" >&2
  if [[ -s "$body_file" ]]; then
    echo "Response body: $(tr -d '\n' < "$body_file" | head -c 200)" >&2
  fi
  fail "Tenant-scoped form ingress returned a non-200 response"
fi

tenant_header="$(awk 'BEGIN{IGNORECASE=1} /^x-tenant-slug:/ {gsub(/\r/, "", $2); print $2}' "$headers_file" | tail -n1)"
legacy_header="$(awk 'BEGIN{IGNORECASE=1} /^x-legacy-route-mode:/ {gsub(/\r/, "", $2); print $2}' "$headers_file" | tail -n1)"

if [[ "$tenant_header" == "$TENANT_SLUG" ]]; then
  pass "x-tenant-slug echoes ${TENANT_SLUG}"
else
  echo "Observed x-tenant-slug: ${tenant_header:-<missing>}" >&2
  fail "Runtime did not confirm the tenant-scoped ingress target"
fi

if [[ -z "$legacy_header" ]]; then
  pass "x-legacy-route-mode is absent on the sanctioned path"
else
  echo "Observed x-legacy-route-mode: ${legacy_header}" >&2
  fail "Sanctioned tenant-scoped ingress should not advertise legacy-route mode"
fi

echo "Smoke passed."
