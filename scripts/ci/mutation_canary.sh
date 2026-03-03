#!/usr/bin/env bash

set -euo pipefail

SCORING_PATH="src/scoring/engine.js"
MUTATION_SIGNATURE='scoreLead(qualificationData, scoringLogic) {'
CANARY_TEST="tests/scoring.test.js"
BACKUP_PATH="$(mktemp)"
ARTIFACT_DIR="${ARTIFACT_DIR:-artifacts}"
mkdir -p "$ARTIFACT_DIR/mutation-canary"
SUMMARY_PATH="$ARTIFACT_DIR/mutation-canary/jest-summary.json"
LOG_PATH="$ARTIFACT_DIR/mutation-canary/mutation.log"

cleanup() {
  if [[ -f "$BACKUP_PATH" ]]; then
    mv "$BACKUP_PATH" "$SCORING_PATH"
  fi
}
trap cleanup EXIT

cp "$SCORING_PATH" "$BACKUP_PATH"

node -e "
const fs = require('fs');
const path = process.argv[1];
const content = fs.readFileSync(path, 'utf8');
const mutated = content.replace(
  /if \\(checkConditions\\(qualificationData, scoringLogic\\.hot\\)\\) \\{/,
  'if (false && checkConditions(qualificationData, scoringLogic.hot)) {'
);
if (mutated === content) {
  throw new Error('Unable to apply mutation.');
}
fs.writeFileSync(path, mutated);
" "$SCORING_PATH"

set +e
npm test \
  -- \
  --ci \
  --runInBand \
  --runTestsByPath "$CANARY_TEST" \
  --json \
  --outputFile="$SUMMARY_PATH" \
  > "$LOG_PATH" 2>&1
status=$?
set -e

if [[ "$status" -eq 0 ]]; then
  echo "Mutation canary failed: targeted tests did not fail under mutation."
  cat "$LOG_PATH"
  exit 1
fi

echo "Mutation canary passed (mutant killed)."
