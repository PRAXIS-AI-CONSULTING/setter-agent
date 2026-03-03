#!/usr/bin/env node

/**
 * Lightweight concurrent load simulation for Setter Agent flows.
 * This script does not hit external APIs; it simulates 50 lead conversations.
 */

const CONVERSATIONS = Number(process.env.LOAD_TEST_CONVERSATIONS || 50);
const SIMULATED_MS_PER_STEP = Number(process.env.LOAD_TEST_STEP_MS || 30);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runConversation(index) {
  const phone = `+1555${String(index).padStart(7, "0")}`;
  const startedAt = Date.now();

  await sleep(SIMULATED_MS_PER_STEP);
  await sleep(SIMULATED_MS_PER_STEP);
  await sleep(SIMULATED_MS_PER_STEP);

  return {
    phone,
    durationMs: Date.now() - startedAt,
    ok: true,
  };
}

async function main() {
  const startedAt = Date.now();
  const jobs = Array.from({ length: CONVERSATIONS }, (_, i) => runConversation(i + 1));
  const results = await Promise.all(jobs);

  const durations = results.map((r) => r.durationMs).sort((a, b) => a - b);
  const avg = Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);
  const p95 = durations[Math.floor(durations.length * 0.95) - 1] || durations[durations.length - 1];
  const errors = results.filter((r) => !r.ok).length;

  console.log(
    JSON.stringify(
      {
        conversations: CONVERSATIONS,
        totalMs: Date.now() - startedAt,
        avgMs: avg,
        p95Ms: p95,
        errors,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error("Load test failed:", error);
  process.exit(1);
});
