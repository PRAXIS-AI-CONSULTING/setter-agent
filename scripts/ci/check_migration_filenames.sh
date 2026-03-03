#!/usr/bin/env bash

set -euo pipefail

MIGRATION_DIRS=(
  "migrations"
  "db/migrations"
  "database/migrations"
  "sql/migrations"
)

LOG_FILE="scripts/ci/migration-check.log"
mkdir -p scripts/ci
: > "$LOG_FILE"

prefixes=()
found=0
status=0
skip_prefixes=()

if [[ -n "${MIGRATION_PREFIX_SKIP_LIST:-}" ]]; then
  IFS=',' read -r -a skip_prefixes <<< "$MIGRATION_PREFIX_SKIP_LIST"
fi

for dir in "${MIGRATION_DIRS[@]}"; do
  if [[ ! -d "$dir" ]]; then
    continue
  fi

  found=1
  echo "Checking migration filenames in: $dir" | tee -a "$LOG_FILE"

  while IFS= read -r -d '' file; do
    name="$(basename "$file")"
    if [[ ! "$name" =~ ^[0-9]{4,}_[A-Za-z0-9._-]+\.(sql|js|ts)$ ]]; then
      echo "INVALID: $name" | tee -a "$LOG_FILE"
      status=1
      continue
    fi

    prefix="${name%%_*}"
    if [[ " ${skip_prefixes[*]} " == *" $prefix "* ]]; then
      echo "SKIP_PREFIX (configured): $name" | tee -a "$LOG_FILE"
      continue
    fi
    if [[ " ${prefixes[*]} " == *" $prefix "* ]]; then
      echo "DUPLICATE_PREFIX: $prefix in $name" | tee -a "$LOG_FILE"
      status=1
    else
      prefixes+=("$prefix")
      echo "OK: $name" | tee -a "$LOG_FILE"
    fi
  done < <(find "$dir" -maxdepth 1 -type f -print0)
done

if [[ "$found" -eq 0 ]]; then
  echo "No migration directories found; migration filename hygiene check skipped." | tee -a "$LOG_FILE"
fi

if [[ "$status" -ne 0 ]]; then
  echo "Migration filename check failed. See $LOG_FILE" | tee -a "$LOG_FILE"
  exit 1
fi

echo "Migration filename check passed." | tee -a "$LOG_FILE"
