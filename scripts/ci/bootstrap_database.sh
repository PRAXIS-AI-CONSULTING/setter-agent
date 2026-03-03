#!/usr/bin/env bash

set -euo pipefail

ARTIFACT_DIR="${ARTIFACT_DIR:-artifacts}"
mkdir -p "$ARTIFACT_DIR"
LOG_PATH="$ARTIFACT_DIR/db-bootstrap.log"

{
  echo "Starting database bootstrap"
  echo "timestamp=$(date -u +%FT%TZ)"
} > "$LOG_PATH"

if [[ -z "${DATABASE_ADMIN_URL:-}" && -z "${DATABASE_URL:-}" ]]; then
echo "No DATABASE_ADMIN_URL or DATABASE_URL provided; skipping DB bootstrap." | tee -a "$LOG_PATH"
exit 0
fi

if ! command -v psql >/dev/null 2>&1; then
  echo "psql not available; skipping DB bootstrap." | tee -a "$LOG_PATH"
  exit 0
fi

if [[ -z "${DATABASE_ADMIN_URL:-}" ]]; then
  DATABASE_ADMIN_URL="$DATABASE_URL"
fi

run_psql_query() {
  local conn_url="$1"
  local sql="$2"
  local label="${3:-psql query}"
  local max_attempts=20
  local attempt=1
  local output
  local status=0

  while (( attempt <= max_attempts )); do
    output="$(psql "$conn_url" -v ON_ERROR_STOP=1 -c "$sql" 2>&1)"
    status=$?
    if [[ "$status" -eq 0 ]]; then
      if [[ -n "$output" ]]; then
        echo "$output" >> "$LOG_PATH"
      fi
      return 0
    fi

    echo "${label} attempt ${attempt}/${max_attempts} failed: $conn_url" | tee -a "$LOG_PATH"
    {
      echo "$output"
    } | tee -a "$LOG_PATH"

    if (( attempt < max_attempts )); then
      sleep 1
      attempt=$((attempt + 1))
      continue
    fi

    echo "${label} failed after ${max_attempts} attempts." | tee -a "$LOG_PATH"
    return 1
  done
}

run_psql_file() {
  local conn_url="$1"
  local file_path="$2"
  local label="${3:-psql file}"
  local max_attempts=20
  local attempt=1
  local output
  local status=0

  while (( attempt <= max_attempts )); do
    output="$(psql "$conn_url" -v ON_ERROR_STOP=1 -f "$file_path" 2>&1)"
    status=$?
    if [[ "$status" -eq 0 ]]; then
      if [[ -n "$output" ]]; then
        echo "$output" >> "$LOG_PATH"
      fi
      return 0
    fi

    echo "${label} attempt ${attempt}/${max_attempts} failed: $file_path" | tee -a "$LOG_PATH"
    {
      echo "$output"
    } | tee -a "$LOG_PATH"

    if (( attempt < max_attempts )); then
      sleep 1
      attempt=$((attempt + 1))
      continue
    fi

    echo "${label} failed after ${max_attempts} attempts." | tee -a "$LOG_PATH"
    return 1
  done
}

run_psql_scalar() {
  local conn_url="$1"
  local sql="$2"
  local label="${3:-psql scalar query}"
  local max_attempts=20
  local attempt=1
  local output
  local status=0

  while (( attempt <= max_attempts )); do
    output="$(psql "$conn_url" -tA -v ON_ERROR_STOP=1 -c "$sql" 2>&1)"
    status=$?
    if [[ "$status" -eq 0 ]]; then
      output="$(printf '%s' "$output" | sed '/^[[:space:]]*$/d' | sed -n '1p')"
      echo "$output"
      return 0
    fi

    echo "${label} attempt ${attempt}/${max_attempts} failed: $conn_url" | tee -a "$LOG_PATH"
    {
      echo "$output"
    } | tee -a "$LOG_PATH"

    if (( attempt < max_attempts )); then
      sleep 1
      attempt=$((attempt + 1))
      continue
    fi

    echo "${label} failed after ${max_attempts} attempts." | tee -a "$LOG_PATH"
    return 1
  done
}

sql_single_quote() {
  printf "'%s'" "${1//\'/\'\'}"
}

sql_double_quote_ident() {
  printf '"%s"' "${1//\"/\"\"}"
}

APP_DB_ROLE="${CI_APP_DB_ROLE:-ci_app_$(date +%s)}"
APP_DB_NAME="${CI_DB_NAME:-speed_to_lead_ci}"
MIGRATION_PREFIX_SKIP_LIST="${MIGRATION_PREFIX_SKIP_LIST:-}"
SKIP_PREFIXES=()
if [[ -n "$MIGRATION_PREFIX_SKIP_LIST" ]]; then
  IFS=',' read -r -a SKIP_PREFIXES <<< "$MIGRATION_PREFIX_SKIP_LIST"
fi

if command -v openssl >/dev/null 2>&1; then
  APP_DB_PASSWORD="${CI_APP_DB_PASSWORD:-$(openssl rand -hex 16)}"
else
  APP_DB_PASSWORD="${CI_APP_DB_PASSWORD:-$(date +%s | sha256sum | cut -d' ' -f1)}"
fi

DB_HOST="$(node -e "const u = new URL(process.env.DATABASE_ADMIN_URL); process.stdout.write(u.hostname || 'localhost');" )"
DB_PORT="$(node -e "const u = new URL(process.env.DATABASE_ADMIN_URL); process.stdout.write(u.port || '5432');" )"
DB_ADMIN_CONN_URL="$(node - <<'NODE'
const adminUrl = new URL(process.env.DATABASE_ADMIN_URL);
adminUrl.pathname = '/postgres';
process.stdout.write(adminUrl.toString());
NODE
)"

TEST_DATABASE_URL="postgresql://${APP_DB_ROLE}:${APP_DB_PASSWORD}@${DB_HOST}:${DB_PORT}/${APP_DB_NAME}"
APP_DB_ROLE_SQL_IDENT="$(sql_double_quote_ident "$APP_DB_ROLE")"
APP_DB_NAME_SQL_IDENT="$(sql_double_quote_ident "$APP_DB_NAME")"
APP_DB_ROLE_SQL_LITERAL="$(sql_single_quote "$APP_DB_ROLE")"
APP_DB_NAME_SQL_LITERAL="$(sql_single_quote "$APP_DB_NAME")"
APP_DB_PASSWORD_SQL_LITERAL="$(sql_single_quote "$APP_DB_PASSWORD")"

CREATE_ROLE_QUERY="
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = ${APP_DB_ROLE_SQL_LITERAL}) THEN
    CREATE ROLE ${APP_DB_ROLE_SQL_IDENT} LOGIN PASSWORD ${APP_DB_PASSWORD_SQL_LITERAL};
  ELSE
    ALTER ROLE ${APP_DB_ROLE_SQL_IDENT} LOGIN PASSWORD ${APP_DB_PASSWORD_SQL_LITERAL};
  END IF;
END
\$\$;
"

DB_EXISTS_QUERY="SELECT 1 FROM pg_database WHERE datname = ${APP_DB_NAME_SQL_LITERAL};"
CREATE_DATABASE_QUERY="CREATE DATABASE ${APP_DB_NAME_SQL_IDENT} OWNER ${APP_DB_ROLE_SQL_IDENT};"
GRANT_QUERY="GRANT ALL PRIVILEGES ON DATABASE ${APP_DB_NAME_SQL_IDENT} TO ${APP_DB_ROLE_SQL_IDENT};"

if ! run_psql_query "$DB_ADMIN_CONN_URL" "$CREATE_ROLE_QUERY" "database bootstrap role query"; then
  if ! run_psql_query "$DATABASE_ADMIN_URL" "$CREATE_ROLE_QUERY" "database bootstrap role query fallback"; then
    exit 1
  fi
fi

DB_EXISTS="$(run_psql_scalar "$DB_ADMIN_CONN_URL" "$DB_EXISTS_QUERY" "database bootstrap existence check")"
DB_EXISTS_STATUS=$?
if [[ "$DB_EXISTS_STATUS" -ne 0 ]]; then
  DB_EXISTS="$(run_psql_scalar "$DATABASE_ADMIN_URL" "$DB_EXISTS_QUERY" "database bootstrap existence check fallback")"
  DB_EXISTS_STATUS=$?
  if [[ "$DB_EXISTS_STATUS" -ne 0 ]]; then
    exit 1
  fi
fi

if [[ -z "${DB_EXISTS:-}" ]]; then
  if ! run_psql_query "$DB_ADMIN_CONN_URL" "$CREATE_DATABASE_QUERY" "database bootstrap create database"; then
    if ! run_psql_query "$DATABASE_ADMIN_URL" "$CREATE_DATABASE_QUERY" "database bootstrap create database fallback"; then
      exit 1
    fi
  fi
fi

if ! run_psql_query "$DB_ADMIN_CONN_URL" "$GRANT_QUERY" "database bootstrap grant query"; then
  if ! run_psql_query "$DATABASE_ADMIN_URL" "$GRANT_QUERY" "database bootstrap grant query fallback"; then
    exit 1
  fi
fi

SCHEMA_FILES=(
  "sql/schema.sql"
  "db/schema.sql"
  "schema.sql"
)
SCHEMA_FILE=""
for candidate in "${SCHEMA_FILES[@]}"; do
  if [[ -f "$candidate" ]]; then
    SCHEMA_FILE="$candidate"
    break
  fi
done

if [[ -n "$SCHEMA_FILE" ]]; then
  echo "Loading schema snapshot: $SCHEMA_FILE" | tee -a "$LOG_PATH"
  if ! run_psql_file "$TEST_DATABASE_URL" "$SCHEMA_FILE" "schema bootstrap"; then
    exit 1
  fi
fi

MIGRATION_DIRS=(
  "migrations"
  "db/migrations"
  "database/migrations"
  "sql/migrations"
)

apply_migrations() {
  local dir="$1"
  if [[ ! -d "$dir" ]]; then
    return 0
  fi

  find "$dir" -maxdepth 1 -type f | sort | while IFS= read -r file; do
    local base
    base="$(basename "$file")"
    if [[ ! "$base" =~ ^[0-9]{4,}_[A-Za-z0-9._-]+\.(sql|js|ts)$ ]]; then
      echo "Skipping non-matching migration filename: $base" | tee -a "$LOG_PATH"
      continue
    fi

    local prefix
    prefix="${base%%_*}"
    if [[ " ${SKIP_PREFIXES[*]} " == *" $prefix "* ]]; then
      echo "Skipping configured migration prefix $prefix: $base" | tee -a "$LOG_PATH"
      continue
    fi

    if [[ "$base" == *.sql ]]; then
      echo "Applying migration: $base" | tee -a "$LOG_PATH"
      if ! run_psql_file "$TEST_DATABASE_URL" "$file" "migration ${base}"; then
        exit 1
      fi
    else
      echo "Skipping non-SQL migration: $base" | tee -a "$LOG_PATH"
    fi
  done
}

for dir in "${MIGRATION_DIRS[@]}"; do
  apply_migrations "$dir"
done

export TEST_DATABASE_URL
export DATABASE_URL="$TEST_DATABASE_URL"
CI_APP_DB_ROLE="${CI_APP_DB_ROLE:-$APP_DB_ROLE}"
CI_APP_DB_PASSWORD="${CI_APP_DB_PASSWORD:-$APP_DB_PASSWORD}"
export CI_APP_DB_ROLE
export CI_APP_DB_PASSWORD
{
  echo "DATABASE_URL=$DATABASE_URL"
  echo "TEST_DATABASE_URL=$TEST_DATABASE_URL"
  echo "CI_APP_DB_ROLE=$CI_APP_DB_ROLE"
  echo "CI_APP_DB_PASSWORD=$CI_APP_DB_PASSWORD"
} >> "$LOG_PATH"

if [[ -n "${GITHUB_ENV:-}" ]]; then
  {
    echo "DATABASE_URL=$DATABASE_URL"
    echo "TEST_DATABASE_URL=$TEST_DATABASE_URL"
    echo "CI_APP_DB_ROLE=$CI_APP_DB_ROLE"
    echo "CI_APP_DB_PASSWORD=$CI_APP_DB_PASSWORD"
  } >> "$GITHUB_ENV"
fi

echo "Database bootstrap completed. URL and credentials masked in artifacts/log." | tee -a "$LOG_PATH"
echo "DB bootstrap done."
