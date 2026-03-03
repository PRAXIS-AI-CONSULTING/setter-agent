#!/usr/bin/env bash

set -euo pipefail

ARTIFACT_DIR="${ARTIFACT_DIR:-artifacts}"
CANARY_TESTS="${CANARY_TESTS:-tests/qualification-engine.test.js tests/scoring.test.js tests/whatsapp.test.js}"
CANARY_RUNS="${CANARY_RUNS:-3}"
mkdir -p "$ARTIFACT_DIR/flake-canary"

read -r -a canary_test_paths <<< "$CANARY_TESTS"
previous_hash=""

for run in $(seq 1 "$CANARY_RUNS"); do
  output_file="$ARTIFACT_DIR/flake-canary/run-${run}-summary.json"
  npm test \
    -- \
    --ci \
    --runInBand \
    --runTestsByPath "${canary_test_paths[@]}" \
    --json \
    --outputFile="$output_file"

  run_hash="$(node -e "const fs=require('fs');const crypto=require('crypto');const summary=JSON.parse(fs.readFileSync(process.argv[1],'utf8'));const rows=[];(summary.testResults||[]).forEach((result)=>{(result.assertionResults||[]).forEach((assertion)=>{rows.push([result.name, assertion.fullName, assertion.status].join('|'));});});rows.sort();process.stdout.write(crypto.createHash('sha256').update(rows.join('\\n')).digest('hex'));console.log();" "$output_file")"

  if [[ -n "$previous_hash" && "$run_hash" != "$previous_hash" ]]; then
    echo "Flake canary failed due unstable summary on run $run."
    echo "previous=$previous_hash"
    echo "current=$run_hash"
    exit 1
  fi

  previous_hash="$run_hash"
done

echo "Flake canary passed."
