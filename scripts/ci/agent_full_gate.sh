#!/usr/bin/env bash

set -euo pipefail

ARTIFACT_DIR="${ARTIFACT_DIR:-artifacts}"
mkdir -p "$ARTIFACT_DIR"

run_quality() {
  npm run lint
  npm run format:check
  ./scripts/ci/check_migration_filenames.sh
}

run_tests() {
  npm test \
    -- \
    --ci \
    --runInBand \
    --coverage \
    --coverageDirectory=coverage \
    --coverageReporters=json-summary \
    --coverageReporters=cobertura \
    --json \
    --outputFile="$ARTIFACT_DIR/jest-summary.json"

  node scripts/ci/enforce_jest_summary_budget.js \
    "$ARTIFACT_DIR/jest-summary.json" \
    scripts/ci/jest-summary-budget.json

  node scripts/ci/check_jest_durations.js \
    "$ARTIFACT_DIR/jest-summary.json" \
    scripts/ci/jest-duration-baseline.json

  ./scripts/ci/flake_canary.sh
  ./scripts/ci/mutation_canary.sh
}

run_security() {
  ./scripts/ci/security_scan.sh
}

run_all() {
  run_quality
  run_tests
  run_security
}

lane="all"
if [[ $# -gt 0 ]]; then
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --lane)
        lane="$2"
        shift 2
        ;;
      *)
        echo "Unknown option: $1"
        echo "Usage: $0 --lane [quality|tests|security|all]"
        exit 1
        ;;
    esac
  done
fi

case "$lane" in
  quality)
    run_quality
    ;;
  tests)
    run_tests
    ;;
  security)
    run_security
    ;;
  all)
    run_all
    ;;
  *)
    echo "Invalid lane: $lane"
    echo "Usage: $0 --lane [quality|tests|security|all]"
    exit 1
    ;;
esac
