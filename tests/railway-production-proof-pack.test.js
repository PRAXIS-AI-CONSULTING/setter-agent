const fs = require("fs");
const path = require("path");

const {
  BLOCKED_STATE_PATTERNS,
  DISALLOWED_ARTIFACT_PATTERNS,
  REPO_DOC_CONTRACTS,
  REQUIRED_CHECKLIST_RULES,
  REQUIRED_JSON_BUNDLE_FILES,
  REQUIRED_PATCH_PROVIDER_CONTRACT,
  REQUIRED_PATCH_SECRET_PLACEHOLDERS,
  REQUIRED_PROOF_BUNDLE_FILES,
  REQUIRED_SUMMARY_CHECKS,
  REQUIRED_TIMELINE_CHECKS,
  SANCTIONED_PROOF_SURFACE_CHECKS,
} = require("./helpers/railway-production-proof-pack-fixtures");

const repoRoot = path.resolve(__dirname, "..");
const checklistPath = path.join(
  repoRoot,
  "docs/internal-railway-proof-checklist.md",
);
const artifactBundleDir = path.join(repoRoot, "artifacts/railway-proof/latest");

function assertContract(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function requireFile(filePath, message) {
  assertContract(fs.existsSync(filePath), message);
}

function readText(relativePath, failureMessage) {
  const absolutePath = path.join(repoRoot, relativePath);
  requireFile(absolutePath, failureMessage);
  return fs.readFileSync(absolutePath, "utf8");
}

function readJson(relativePath, failureMessage) {
  const absolutePath = path.join(repoRoot, relativePath);
  requireFile(absolutePath, failureMessage);

  try {
    return JSON.parse(fs.readFileSync(absolutePath, "utf8"));
  } catch (error) {
    throw new Error(
      `S04 contract: ${relativePath} must be valid JSON so future Railway proof artifacts can be inspected automatically (${error.message}).`,
    );
  }
}

function assertChecks(contents, checks, contextLabel) {
  for (const check of checks) {
    assertContract(
      check.pattern.test(contents),
      `S04 contract: ${contextLabel} must mention ${check.label} so the Railway proof pack stays executable and truthful.`,
    );
  }
}

function getByPath(value, segments) {
  return segments.reduce(
    (current, key) => (current && current[key] !== undefined ? current[key] : undefined),
    value,
  );
}

function assertPlaceholderString(value, contextLabel) {
  assertContract(
    typeof value === "string" && /replace-with|redacted|masked|\*\*\*/i.test(value),
    `${contextLabel} must stay a tenant-safe placeholder instead of a real secret value.`,
  );
}

function readArtifact(relativeFileName) {
  const absolutePath = path.join(artifactBundleDir, relativeFileName);
  requireFile(
    absolutePath,
    `S04 contract: missing artifacts/railway-proof/latest/${relativeFileName}; T03 must ship the stable Railway proof bundle file before R001 can be claimed.`,
  );
  return fs.readFileSync(absolutePath, "utf8");
}

describe("S04 Railway production proof-pack contract", () => {
  test("checklist contract: the Railway proof checklist reuses the sanctioned helper, smoke, and diagnostics path while freezing provider and lifecycle rules", () => {
    requireFile(
      checklistPath,
      "S04 contract: missing docs/internal-railway-proof-checklist.md; T02 must publish the canonical Railway proof checklist before live-proof claims are allowed.",
    );

    const contents = fs.readFileSync(checklistPath, "utf8");
    assertChecks(
      contents,
      SANCTIONED_PROOF_SURFACE_CHECKS,
      "docs/internal-railway-proof-checklist.md",
    );
    assertChecks(
      contents,
      REQUIRED_CHECKLIST_RULES,
      "docs/internal-railway-proof-checklist.md",
    );
  });

  test("patch contract: the Railway live-proof patch stays inside the packaged wedge and tenant-held secret model", () => {
    const patch = readJson(
      "docs/internal/payloads/tenant-railway-proof-patch.json",
      "S04 contract: missing docs/internal/payloads/tenant-railway-proof-patch.json; T02 must ship the live-proof patch that layers onto the S02 starters.",
    );

    for (const contract of REQUIRED_PATCH_PROVIDER_CONTRACT) {
      expect(getByPath(patch, contract.path)).toBe(contract.expected);
    }

    const bookingProvider =
      getByPath(patch, ["config", "booking", "provider"]) ||
      getByPath(patch, ["config", "calendar", "provider"]);
    expect(bookingProvider).toBe("calendly");

    for (const placeholderContract of REQUIRED_PATCH_SECRET_PLACEHOLDERS) {
      assertPlaceholderString(
        getByPath(patch, placeholderContract.path),
        `S04 contract: tenant-railway-proof-patch.json ${placeholderContract.label}`,
      );
    }

    assertContract(
      !/twilio|gohighlevel|pipedrive/i.test(JSON.stringify(patch)),
      "S04 contract: tenant-railway-proof-patch.json must stay inside the packaged Meta + HubSpot + Calendly wedge instead of broadening live proof to secondary providers.",
    );
  });

  test("bundle contract: artifacts/railway-proof/latest contains the exact stable proof-bundle file set and parseable JSON artifacts", () => {
    requireFile(
      artifactBundleDir,
      "S04 contract: missing artifacts/railway-proof/latest/; T03 must create the stable Railway proof bundle path before proof summaries can be trusted.",
    );

    for (const relativeFileName of REQUIRED_PROOF_BUNDLE_FILES) {
      readArtifact(relativeFileName);
    }

    for (const relativeFileName of REQUIRED_JSON_BUNDLE_FILES) {
      const contents = readArtifact(relativeFileName);
      try {
        const parsed = JSON.parse(contents);
        assertContract(
          parsed && typeof parsed === "object" && !Array.isArray(parsed),
          `S04 contract: artifacts/railway-proof/latest/${relativeFileName} must decode to a JSON object for future automation and diffing.`,
        );
      } catch (error) {
        throw new Error(
          `S04 contract: artifacts/railway-proof/latest/${relativeFileName} must be valid JSON (${error.message}).`,
        );
      }
    }
  });

  test("summary contract: summary.md captures the proof boundary, explicit blocked-or-success state, and rejects fake-green shorthand", () => {
    const summary = readArtifact("summary.md");
    assertChecks(summary, REQUIRED_SUMMARY_CHECKS, "artifacts/railway-proof/latest/summary.md");

    const hasBlockedSignal = BLOCKED_STATE_PATTERNS.some((pattern) => pattern.test(summary));
    const hasSuccessSignal =
      /proof\s+(passed|complete|completed|successful|succeeded)|execution status:\s*success/i.test(
        summary,
      );

    assertContract(
      hasBlockedSignal || hasSuccessSignal,
      "S04 contract: artifacts/railway-proof/latest/summary.md must make the current state explicit: either a real success signal or a blocked/not-executed live-proof handoff.",
    );

    if (hasBlockedSignal) {
      assertContract(
        !/proof\s+(passed|complete|completed|successful)|execution status:\s*success/i.test(
          summary,
        ),
        "S04 contract: a blocked or scaffold summary must not claim success before real Railway deploy, provider confirmation, and lifecycle evidence exist.",
      );
    }
  });

  test("artifact safety contract: proof timeline and smoke transcript preserve sanctioned proof evidence without leaking tenant secrets or unsafe artifacts", () => {
    const timeline = readArtifact("proof-timeline.md");
    const smokeTranscript = readArtifact("smoke-transcript.txt");
    assertChecks(
      timeline,
      REQUIRED_TIMELINE_CHECKS,
      "artifacts/railway-proof/latest/proof-timeline.md",
    );

    assertContract(
      /request id|x-tenant-slug|scripts\/test-webhook\.sh/i.test(smokeTranscript),
      "S04 contract: artifacts/railway-proof/latest/smoke-transcript.txt must preserve the sanctioned smoke proof surface (request id, x-tenant-slug, or scripts/test-webhook.sh) instead of an ad hoc success note.",
    );

    const artifactContents = REQUIRED_PROOF_BUNDLE_FILES.map((relativeFileName) => ({
      relativeFileName,
      contents: readArtifact(relativeFileName),
    }));

    for (const artifact of artifactContents) {
      for (const unsafePattern of DISALLOWED_ARTIFACT_PATTERNS) {
        assertContract(
          !unsafePattern.pattern.test(artifact.contents),
          `S04 contract: artifacts/railway-proof/latest/${artifact.relativeFileName} must not include ${unsafePattern.label}; the proof bundle has to stay tenant-safe and shareable.`,
        );
      }
    }
  });

  test("repo doc wiring contract: README and Railway/operator docs point to one proof pack, verifier, and blocked-state handoff", () => {
    for (const contract of REPO_DOC_CONTRACTS) {
      const contents = readText(
        contract.relativePath,
        `S04 contract: missing ${contract.relativePath}; future tasks must keep Railway proof guidance in checked-in docs, not tribal knowledge.`,
      );
      assertChecks(contents, contract.checks, contract.relativePath);
    }
  });
});
