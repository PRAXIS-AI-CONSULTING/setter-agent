#!/usr/bin/env bash

set -euo pipefail

ARTIFACT_DIR="${ARTIFACT_DIR:-artifacts}"
mkdir -p "$ARTIFACT_DIR"
OUTPUT="$ARTIFACT_DIR/npm-audit.json"
LOG="$ARTIFACT_DIR/npm-audit.log"

if npm audit --omit=dev --audit-level=high --json > "$OUTPUT" 2> "$LOG"; then
  echo "npm audit passed with no high severity vulnerabilities."
  exit 0
fi

node - "$OUTPUT" "$LOG" <<'NODE'
const fs = require('fs');

const OUTPUT_PATH = process.argv[2];
const LOG_PATH = process.argv[3];

let payload = {};
let auditOutput = '';

try {
  auditOutput = fs.readFileSync(OUTPUT_PATH, 'utf8') || '';
  payload = auditOutput ? JSON.parse(auditOutput) : {};
} catch (error) {
  console.error('npm audit output is not valid JSON.');
  console.error(error.message);
  console.error('Raw audit output:');
  console.error(fs.readFileSync(LOG_PATH, 'utf8') || '');
  process.exit(1);
}

const ignoreIds = new Set(
  (process.env.NPM_AUDIT_IGNORE_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean),
);

const vulnerabilities = payload.vulnerabilities || {};
const unresolved = [];

const rawMessage = String(
  (payload.error && (payload.error.code || payload.error.message || payload.message)) || ''
).toLowerCase();
const networkFailure = [
  'eai_again',
  'enotfound',
  'econnrefused',
  'etimedout',
  'getaddrinfo',
  'network',
].some((token) => rawMessage.includes(token));

const allowNetworkFailure = (
  process.env.NPM_AUDIT_ALLOW_NETWORK_FAILURES === 'true' ||
  (process.env.CI !== 'true' && process.env.NPM_AUDIT_ALLOW_NETWORK_FAILURES !== 'false')
);

if (payload.error) {
  const summary = payload.error.summary || 'no summary available';
  console.error(`npm audit command reported an error: ${payload.error.code || 'unknown'}`);
  console.error(summary);

  if (payload.error.issues) {
    for (const issue of payload.error.issues) {
      console.error(` - ${issue.summary || issue}`);
    }
  }

  if (networkFailure && allowNetworkFailure && Object.keys(vulnerabilities).length === 0) {
    console.warn('Treating audit network failure as non-blocking in this run.');
    process.exit(0);
  }
}

for (const [packageName, vuln] of Object.entries(vulnerabilities)) {
  const advisories = new Set();
  if (Array.isArray(vuln.via)) {
    for (const via of vuln.via) {
      if (typeof via === 'string') {
        continue;
      }
    if (via.source?.id) {
      advisories.add(String(via.source.id));
    }
    if (via.name) {
      advisories.add(String(via.name));
    }
    if (via.data?.id) {
      advisories.add(String(via.data.id));
    }
  }
  }

  const unignored = Array.from(advisories).filter(
    (entry) => !(ignoreIds.has(entry) || ignoreIds.has(packageName)),
  );
  if (unignored.length > 0) {
    const details = [];
    for (const via of vuln.via || []) {
      if (typeof via === 'string' || !via) {
        continue;
      }
      const tags = [];
      if (via.source?.id) tags.push(`id:${via.source.id}`);
      if (via.name) tags.push(`name:${via.name}`);
      if (via.url) tags.push(via.url);
      if (via.title) tags.push(via.title);
      if (tags.length > 0) {
        details.push(tags.join(' | '));
      }
    }

    unresolved.push({
      package: packageName,
      severity: vuln.severity,
      advisories: unignored,
      details: details.join(' || '),
    });
  }
}

if (unresolved.length > 0) {
  const ignoreText = ignoreIds.size
    ? `ignores configured: ${Array.from(ignoreIds).join(', ')}`
    : 'no ignore list configured';
  console.error(`npm audit found ${unresolved.length} unresolved vulnerabilities (${ignoreText})`);
  for (const item of unresolved) {
    console.error(
      `- ${item.package} (${item.severity}): ${item.advisories.join(', ')}`
    );
    if (item.details) {
      console.error(`  details: ${item.details}`);
    }
  }
  process.exit(1);
}

if (payload.error) {
  console.error('npm audit reported an error and no unresolved vulnerabilities were found.');
  process.exit(1);
}

if (ignoreIds.size > 0) {
  console.error('npm audit reported vulnerabilities but all are ignored via NPM_AUDIT_IGNORE_IDS.');
} else {
  console.error('npm audit produced no actionable vulnerabilities.');
}
process.exit(0);
NODE
