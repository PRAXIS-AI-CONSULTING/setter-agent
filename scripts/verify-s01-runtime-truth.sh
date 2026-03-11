#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

failures=0

pass() {
  echo "PASS: $1"
}

fail() {
  echo "FAIL: $1"
  failures=$((failures + 1))
}

check_file() {
  local path="$1"
  local message="$2"
  if [[ -f "$path" ]]; then
    pass "$message"
  else
    fail "$message"
  fi
}

check_contains() {
  local path="$1"
  local pattern="$2"
  local message="$3"
  if grep -Eq "$pattern" "$path"; then
    pass "$message"
  else
    fail "$message"
  fi
}

check_not_contains() {
  local path="$1"
  local pattern="$2"
  local message="$3"
  if grep -Eq "$pattern" "$path"; then
    fail "$message"
  else
    pass "$message"
  fi
}

check_node() {
  local message="$1"
  local script="$2"
  if node -e "$script" >/dev/null; then
    pass "$message"
  else
    fail "$message"
  fi
}

echo "== S01 runtime truth verifier =="

check_file "railway.json" "railway.json exists"
check_node \
  "Railway deploy surface keeps npm start + /health" \
  'const railway = require("./railway.json"); if (railway.deploy?.startCommand !== "npm start" || railway.deploy?.healthcheckPath !== "/health") process.exit(1);'

check_file "config/.env.example" "config/.env.example exists"
check_contains "config/.env.example" '^OPENAI_API_KEY=' "env template defines OPENAI_API_KEY"
check_contains "config/.env.example" '^SUPABASE_URL=' "env template defines SUPABASE_URL"
check_contains "config/.env.example" '^SUPABASE_SERVICE_ROLE_KEY=' "env template defines SUPABASE_SERVICE_ROLE_KEY"
check_contains "config/.env.example" '^REDIS_URL=' "env template defines REDIS_URL"
check_contains "config/.env.example" '^ADMIN_API_KEY=' "env template defines ADMIN_API_KEY"
check_contains "config/.env.example" '^LEGACY_TENANT_SLUG=' "env template defines LEGACY_TENANT_SLUG for migration-only aliases"
check_not_contains "config/.env.example" '^WHATSAPP_' "env template does not advertise WhatsApp env as shared platform config"
check_not_contains "config/.env.example" '^TWILIO_' "env template does not advertise Twilio env as shared platform config"
check_not_contains "config/.env.example" '^HUBSPOT_' "env template does not advertise HubSpot env as shared platform config"
check_not_contains "config/.env.example" '^PIPEDRIVE_' "env template does not advertise Pipedrive env as shared platform config"
check_not_contains "config/.env.example" '^GHL_' "env template does not advertise GoHighLevel env as shared platform config"
check_not_contains "config/.env.example" '^CALENDLY_' "env template does not advertise Calendly env as shared platform config"
check_not_contains "config/.env.example" '^CALCOM_' "env template does not advertise Cal.com env as shared platform config"
check_not_contains "config/.env.example" '^SMTP_' "env template does not advertise SMTP env as shared platform config"

check_file "README.md" "README.md exists"
check_contains "README.md" 'Railway' "README mentions Railway deployment truth"
check_contains "README.md" '/admin/runtime/diagnostics' "README points operators to admin runtime diagnostics"
check_contains "README.md" '/webhook/:tenantSlug/form' "README documents the tenant-scoped form ingress"
check_contains "README.md" 'scripts/test-webhook\.sh' "README points operators to the sanctioned smoke helper"
check_contains "README.md" 'docs/railway-runbook\.md' "README links to the Railway runbook"
check_not_contains "README.md" 'docker-compose\.prod\.yml' "README does not present docker-compose.prod.yml as the production source of truth"
check_not_contains "README.md" '/webhook/form' "README does not advertise the unscoped legacy form alias"

check_file "docs/railway-runbook.md" "docs/railway-runbook.md exists"
check_contains "docs/railway-runbook.md" 'railway up' "runbook documents Railway deploy command"
check_contains "docs/railway-runbook.md" '/health' "runbook documents health inspection"
check_contains "docs/railway-runbook.md" '/admin/runtime/diagnostics' "runbook documents admin diagnostics inspection"
check_contains "docs/railway-runbook.md" '/webhook/:tenantSlug/form' "runbook documents the tenant-scoped ingress path"
check_contains "docs/railway-runbook.md" 'scripts/test-webhook\.sh' "runbook documents the sanctioned smoke helper"
check_contains "docs/railway-runbook.md" 'LEGACY_TENANT_SLUG' "runbook documents migration-only legacy alias behavior"

check_file "scripts/test-webhook.sh" "scripts/test-webhook.sh exists"
check_contains "scripts/test-webhook.sh" 'tenant' "smoke helper documents tenant slug input"
check_contains "scripts/test-webhook.sh" '/webhook/.+form' "smoke helper targets a form webhook path"
check_not_contains "scripts/test-webhook.sh" '/webhook/form' "smoke helper avoids the unscoped /webhook/form legacy alias"

check_node \
  "package.json test:webhook points at the smoke helper" \
  'const pkg = require("./package.json"); if (pkg.scripts?.["test:webhook"] !== "./scripts/test-webhook.sh") process.exit(1);'
check_node \
  "package.json deploy surface is Railway-only or absent" \
  'const pkg = require("./package.json"); const scripts = pkg.scripts || {}; if (scripts.deploy && scripts.deploy !== "npm run deploy:railway") process.exit(1); if (scripts["deploy:railway"] !== "railway up") process.exit(1);'

check_file "docker-compose.prod.yml" "docker-compose.prod.yml exists"
check_node \
  "docker-compose.prod.yml does not reference a missing env file" \
  'const fs = require("fs"); const compose = fs.readFileSync("docker-compose.prod.yml", "utf8"); const match = compose.match(/env_file:\s*\n\s*-\s*(.+)/); if (match && !fs.existsSync(match[1].trim().replace(/^\.\//, ""))) process.exit(1);'
check_contains "docker-compose.prod.yml" 'Local parity reference only|Production source of truth is Railway' "docker-compose.prod.yml is demoted to a local parity surface"

if [[ "$failures" -gt 0 ]]; then
  echo ""
  echo "Verifier failed with $failures contract drift issue(s)."
  exit 1
fi

echo ""
echo "Verifier passed."
