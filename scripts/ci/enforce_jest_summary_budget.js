#!/usr/bin/env node

const fs = require('fs');

function readJson(path) {
  const raw = fs.readFileSync(path, 'utf8');
  return JSON.parse(raw);
}

function resolveMetric(summary, metric) {
  if (metric === 'failed') {
    return Number(summary.numFailedTests || 0);
  }
  if (metric === 'errors') {
    return Number(summary.numRuntimeErrorTestSuites || summary.numFailedTestSuites || 0);
  }
  if (metric === 'skipped') {
    return Number(summary.numPendingTests || 0);
  }
  if (metric === 'xfailed') {
  return Number(summary.numTodoTests || 0);
  }
  if (metric === 'xpassed') {
    return Number(summary.numPassesInTodo || 0);
  }
  return 0;
}

function main(summaryFile, budgetFile) {
  const summary = readJson(summaryFile);
  const budgets = readJson(budgetFile);
  const checks = [
    { name: 'failed', observed: resolveMetric(summary, 'failed') },
    { name: 'errors', observed: resolveMetric(summary, 'errors') },
    { name: 'skipped', observed: resolveMetric(summary, 'skipped') },
    { name: 'xfailed', observed: resolveMetric(summary, 'xfailed') },
    { name: 'xpassed', observed: resolveMetric(summary, 'xpassed') },
  ];

  let failed = false;
  for (const check of checks) {
    const budget = Number(budgets[check.name] ?? 0);
    const status = check.observed <= budget ? 'pass' : 'fail';
    console.log(`${check.name}: observed=${check.observed} budget=${budget} status=${status}`);
    if (check.observed > budget) {
      failed = true;
    }
  }

  if (failed) {
    console.error('Jest summary budget check failed');
    process.exit(1);
  }

  console.log('Jest summary budget check passed');
}

if (process.argv.length < 4) {
  console.error('Usage: node enforce_jest_summary_budget.js <jest-summary-json> <budget-json>');
  process.exit(1);
}

main(process.argv[2], process.argv[3]);
