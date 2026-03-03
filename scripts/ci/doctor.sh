#!/usr/bin/env bash

set -euo pipefail

echo "=== Sentinel-style CI doctor ==="
echo "Working dir: $(pwd)"
echo "Node: $(node --version)"
echo "npm: $(npm --version)"
echo "Git: $(git --version)"
echo "Shell: $SHELL"
echo "ARTIFACT_DIR: ${ARTIFACT_DIR:-artifacts}"

if [[ -f package.json ]]; then
  echo "package.json present: ok"
else
  echo "package.json missing"
  exit 1
fi

if [[ -f package-lock.json ]]; then
  echo "lockfile present: package-lock.json"
else
  echo "lockfile missing: install may be non-deterministic"
fi

if command -v redis-cli >/dev/null 2>&1; then
  echo "redis-cli present"
else
  echo "redis-cli missing (installing redis is optional for unit tests)"
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL not set (expected no DB migrations in this repository)"
else
  echo "DATABASE_URL set (masked): $(printf '%s' "$DATABASE_URL" | sed 's|://[^@]*@|://***@|')"
fi

if [[ -n "${WHATSAPP_WEBHOOK_SECRET:-}" ]]; then
  echo "WHATSAPP_WEBHOOK_SECRET set"
fi

if [[ -n "${TWILIO_AUTH_TOKEN:-}" ]]; then
  echo "TWILIO_AUTH_TOKEN set"
fi

if [[ -d coverage ]]; then
  echo "coverage directory exists"
fi

if [[ -d node_modules ]]; then
  echo "node_modules exists"
else
  echo "node_modules missing: run scripts/ci/install_dependencies.sh"
fi
