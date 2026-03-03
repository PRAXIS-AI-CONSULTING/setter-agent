#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function normalizeTestFile(filePathName) {
  if (!filePathName) {
    return filePathName;
  }

  const normalized = filePathName.replaceAll('\\', '/');
  const marker = '/tests/';
  if (normalized.includes(marker)) {
    return normalized.slice(normalized.indexOf('tests/'));
  }
  return path.basename(normalized);
}

function buildCurrentDurations(summary) {
  const durations = new Map();
  for (const result of summary.testResults || []) {
    const label = normalizeTestFile(result.name || result.testFilePath || '');
    const duration = Number(result.perfStats?.runtime || 0) / 1000;
    if (label) {
      durations.set(label, duration);
    }
  }
  return durations;
}

function main(summaryFile, baselineFile) {
  const summary = readJson(summaryFile);
  const baseline = readJson(baselineFile);
  const multiplier = Number(baseline.multiplier ?? 2);
  const graceSeconds = Number(baseline.graceSeconds ?? 1);
  const tests = baseline.tests || {};

  const current = buildCurrentDurations(summary);
  const regressions = [];

  for (const [testName, baseSeconds] of Object.entries(tests)) {
    const currentSeconds = current.get(testName) ?? current.get(path.basename(testName)) ?? 0;
    const limit = Number(baseSeconds) * multiplier + graceSeconds;
    if (currentSeconds > limit) {
      regressions.push({ testName, currentSeconds, baseSeconds, limit });
    }
  }

  for (const [testName, currentSeconds] of current.entries()) {
    if (!tests[testName]) {
      console.log(`INFO: duration baseline missing for ${testName}; observed ${currentSeconds.toFixed(3)}s`);
    }
  }

  if (regressions.length > 0) {
    console.error('Duration regression check failed');
    for (const entry of regressions) {
      console.error(
        ` - ${entry.testName}: observed ${entry.currentSeconds.toFixed(3)}s, ` +
          `baseline ${entry.baseSeconds.toFixed(3)}s, limit ${entry.limit.toFixed(3)}s`
      );
    }
    process.exit(1);
  }

  console.log('Duration regression check passed');
}

if (process.argv.length < 4) {
  console.error('Usage: node check_jest_durations.js <jest-summary-json> <duration-baseline-json>');
  process.exit(1);
}

main(process.argv[2], process.argv[3]);
