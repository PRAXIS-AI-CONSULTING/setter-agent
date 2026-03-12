#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

node <<'NODE'
const fs = require('fs');
const path = require('path');
const {
  BLOCKED_STATE_PATTERNS,
  DISALLOWED_ARTIFACT_PATTERNS,
  REPO_DOC_CONTRACTS,
  REQUIRED_JSON_BUNDLE_FILES,
  REQUIRED_PROOF_BUNDLE_FILES,
  REQUIRED_SUMMARY_CHECKS,
  REQUIRED_TIMELINE_CHECKS,
} = require('./tests/helpers/railway-production-proof-pack-fixtures');

const bundleDir = path.join(process.cwd(), 'artifacts/railway-proof/latest');
const failures = [];

function pass(message) {
  console.log(`PASS: ${message}`);
}

function fail(message) {
  console.log(`FAIL: ${message}`);
  failures.push(message);
}

function readArtifact(relativeFileName) {
  const absolutePath = path.join(bundleDir, relativeFileName);
  if (!fs.existsSync(absolutePath)) {
    fail(`missing artifacts/railway-proof/latest/${relativeFileName}`);
    return null;
  }

  pass(`artifacts/railway-proof/latest/${relativeFileName} exists`);
  return fs.readFileSync(absolutePath, 'utf8');
}

function readRepoDoc(relativePath) {
  const absolutePath = path.join(process.cwd(), relativePath);
  if (!fs.existsSync(absolutePath)) {
    fail(`missing ${relativePath}`);
    return null;
  }

  pass(`${relativePath} exists`);
  return fs.readFileSync(absolutePath, 'utf8');
}

function checkPatterns(contents, checks, label) {
  for (const check of checks) {
    if (check.pattern.test(contents)) {
      pass(`${label} mentions ${check.label}`);
    } else {
      fail(`${label} must mention ${check.label}`);
    }
  }
}

function ensureJsonObject(relativeFileName, requiredKeys) {
  const contents = readArtifact(relativeFileName);
  if (contents === null) {
    return null;
  }

  try {
    const parsed = JSON.parse(contents);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      fail(`${relativeFileName} must decode to a JSON object`);
      return null;
    }

    pass(`${relativeFileName} parses as a JSON object`);

    for (const key of requiredKeys) {
      if (Object.prototype.hasOwnProperty.call(parsed, key)) {
        pass(`${relativeFileName} includes ${key}`);
      } else {
        fail(`${relativeFileName} is missing ${key}`);
      }
    }

    return parsed;
  } catch (error) {
    fail(`${relativeFileName} must be valid JSON (${error.message})`);
    return null;
  }
}

console.log('== S04 Railway proof-pack verifier ==');

if (!fs.existsSync(bundleDir)) {
  fail('missing artifacts/railway-proof/latest/ directory');
} else {
  pass('artifacts/railway-proof/latest/ directory exists');
}

const artifactContents = {};
for (const relativeFileName of REQUIRED_PROOF_BUNDLE_FILES) {
  const contents = readArtifact(relativeFileName);
  if (contents !== null) {
    artifactContents[relativeFileName] = contents;
  }
}

const requiredJsonShape = {
  'deploy-context.json': [
    'execution_status',
    'tenant_slug',
    'railway_deployment_reference',
    'single_service_caveat',
    'blocked_reason',
  ],
  'preflight-health.json': [
    'execution_status',
    'captured_via',
    'request_url',
    'http_status',
    'ready',
  ],
  'preflight-runtime-diagnostics.json': [
    'execution_status',
    'captured_via',
    'request_url',
    'tenant_slug',
    'last_error',
  ],
  'post-booking-runtime-diagnostics.json': [
    'execution_status',
    'captured_via',
    'request_url',
    'tenant_slug',
    'booking_confirmation',
    'provider_confirmation_status',
  ],
};

for (const relativeFileName of REQUIRED_JSON_BUNDLE_FILES) {
  ensureJsonObject(relativeFileName, requiredJsonShape[relativeFileName] || []);
}

const summary = artifactContents['summary.md'];
if (summary) {
  checkPatterns(summary, REQUIRED_SUMMARY_CHECKS, 'summary.md');
  const hasBlockedSignal = BLOCKED_STATE_PATTERNS.some((pattern) => pattern.test(summary));
  const hasSuccessSignal = /proof\s+(passed|complete|completed|successful|succeeded)|execution status:\s*success/i.test(summary);

  if (hasBlockedSignal || hasSuccessSignal) {
    pass('summary.md states an explicit blocked or success status');
  } else {
    fail('summary.md must state an explicit blocked or success status');
  }

  if (hasBlockedSignal && hasSuccessSignal) {
    fail('summary.md cannot mix blocked wording with success claims');
  } else if (hasBlockedSignal) {
    pass('summary.md keeps blocked-state wording separate from success claims');
  }

  if (/missing live prerequisite/i.test(summary)) {
    pass('summary.md names the missing live prerequisite handoff wording');
  } else {
    fail('summary.md must name the missing live prerequisite when the bundle is blocked');
  }
}

const timeline = artifactContents['proof-timeline.md'];
if (timeline) {
  checkPatterns(timeline, REQUIRED_TIMELINE_CHECKS, 'proof-timeline.md');
}

const smokeTranscript = artifactContents['smoke-transcript.txt'];
if (smokeTranscript) {
  if (/request id|x-tenant-slug|scripts\/test-webhook\.sh/i.test(smokeTranscript)) {
    pass('smoke-transcript.txt preserves sanctioned smoke evidence');
  } else {
    fail('smoke-transcript.txt must preserve request id, x-tenant-slug, or scripts/test-webhook.sh evidence');
  }
}

for (const [relativeFileName, contents] of Object.entries(artifactContents)) {
  for (const unsafePattern of DISALLOWED_ARTIFACT_PATTERNS) {
    if (unsafePattern.pattern.test(contents)) {
      fail(`${relativeFileName} leaks ${unsafePattern.label}`);
    }
  }
  pass(`${relativeFileName} passed redaction checks`);
}

for (const contract of REPO_DOC_CONTRACTS) {
  const contents = readRepoDoc(contract.relativePath);
  if (contents) {
    checkPatterns(contents, contract.checks, contract.relativePath);
  }
}

if (failures.length > 0) {
  console.log('');
  console.log(`Verifier failed with ${failures.length} issue(s).`);
  process.exit(1);
}

console.log('');
console.log('Verifier passed.');
NODE
