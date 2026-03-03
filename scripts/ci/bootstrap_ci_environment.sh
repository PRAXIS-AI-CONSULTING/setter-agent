#!/usr/bin/env bash

set -euo pipefail

ARTIFACT_DIR="${ARTIFACT_DIR:-artifacts}"
mkdir -p "$ARTIFACT_DIR"

if command -v openssl >/dev/null 2>&1; then
  CI_WEBHOOK_SECRET="${CI_WEBHOOK_SECRET:-$(openssl rand -hex 16)}"
else
  CI_WEBHOOK_SECRET="${CI_WEBHOOK_SECRET:-$(date +%s | sha256sum | cut -d' ' -f1)}"
fi

export CI_WEBHOOK_SECRET
export CI_SHARED_SECRET="${CI_SHARED_SECRET:-$CI_WEBHOOK_SECRET}"
export CI_RUNTIME_SEED="${CI_RUNTIME_SEED:-$(date +%s)}"

{
  echo "CI_WEBHOOK_SECRET=$CI_WEBHOOK_SECRET"
  echo "CI_SHARED_SECRET=$CI_SHARED_SECRET"
  echo "CI_RUNTIME_SEED=$CI_RUNTIME_SEED"
} > "$ARTIFACT_DIR/ci-secrets.env"

if [[ -n "${GITHUB_ENV:-}" ]]; then
  {
    echo "CI_WEBHOOK_SECRET=$CI_WEBHOOK_SECRET"
    echo "CI_SHARED_SECRET=$CI_SHARED_SECRET"
    echo "CI_RUNTIME_SEED=$CI_RUNTIME_SEED"
  } >> "$GITHUB_ENV"
fi

if [[ -n "${DATABASE_URL:-}" ]]; then
  if [[ -z "${TEST_DATABASE_URL:-}" ]]; then
    export TEST_DATABASE_URL="$DATABASE_URL"
  fi

  {
    echo "DATABASE_URL=$DATABASE_URL"
    echo "TEST_DATABASE_URL=$TEST_DATABASE_URL"
  } >> "$ARTIFACT_DIR/ci-secrets.env"

  if [[ -n "${GITHUB_ENV:-}" ]]; then
    {
      echo "DATABASE_URL=$DATABASE_URL"
      echo "TEST_DATABASE_URL=$TEST_DATABASE_URL"
    } >> "$GITHUB_ENV"
  fi
fi

echo "CI runtime secrets written to $ARTIFACT_DIR/ci-secrets.env"
