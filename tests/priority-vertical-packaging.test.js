const {
  ACTIVE_WEDGES,
  PRIMARY_STACK,
  SUPPORT_TIER_DOC_PATH,
  REFERENCE_CONFIG_PATHS,
  assertContract,
  includesEvery,
  isAlignedToActivePackage,
  isClearlyDemotedReference,
  matchesSupportBoundary,
  readJson,
  readText,
  summarizeConfigSurface,
} = require("./helpers/priority-vertical-packaging-fixtures");

const INTERNAL_DOC_PATHS = [
  "docs/internal-onboarding-checklist.md",
  "docs/internal-ops-runbook.md",
  "docs/internal-troubleshooting-matrix.md",
];

describe("S03 priority vertical packaging contract", () => {
  test("top-level support-tier doc defines the active wedge, primary stack, and honest boundary for secondary + legacy surfaces", () => {
    const contents = readText(
      SUPPORT_TIER_DOC_PATH,
      `S03 packaging contract: missing ${SUPPORT_TIER_DOC_PATH}; T03 must publish one authoritative support-tier doc for the active package.`,
    );

    assertContract(
      includesEvery(contents, ACTIVE_WEDGES),
      `S03 packaging contract: ${SUPPORT_TIER_DOC_PATH} must name dental, med_spa, and real_estate as the active wedge.`,
    );

    assertContract(
      includesEvery(contents, PRIMARY_STACK),
      `S03 packaging contract: ${SUPPORT_TIER_DOC_PATH} must name Meta + HubSpot + Calendly as the sanctioned primary stack.`,
    );

    const boundary = matchesSupportBoundary(contents);
    assertContract(
      boundary.namesSecondaryBoundary,
      `S03 packaging contract: ${SUPPORT_TIER_DOC_PATH} must label secondary providers/wedges honestly instead of implying parity with the active package.`,
    );
    assertContract(
      boundary.namesLegacyBoundary,
      `S03 packaging contract: ${SUPPORT_TIER_DOC_PATH} must label legacy ingress/history as migration-only or reference-only.`,
    );
  });

  test("README routes readers to the support-tier contract and stops using Twilio-flavored samples as the active M001 story", () => {
    const contents = readText(
      "README.md",
      "S03 packaging contract: missing README.md; the active package must be discoverable from the repo root.",
    );

    assertContract(
      contents.includes(SUPPORT_TIER_DOC_PATH),
      `S03 packaging contract: README.md must point readers to ${SUPPORT_TIER_DOC_PATH} as the authoritative packaging surface.`,
    );
    assertContract(
      includesEvery(contents, ACTIVE_WEDGES),
      "S03 packaging contract: README.md must name dental, med_spa, and real_estate as the active wedge instead of relying on tribal knowledge.",
    );
    assertContract(
      /meta[\s\S]*hubspot[\s\S]*calendly/i.test(contents),
      "S03 packaging contract: README.md must name Meta + HubSpot + Calendly as the sanctioned primary stack.",
    );
    assertContract(
      !/"twilio"\s*:\s*\{/i.test(contents),
      "S03 packaging contract: README.md must not keep a Twilio messaging block inside the active tenant example; secondary providers need separate, clearly demoted framing.",
    );
  });

  test("prompt docs list med_spa as a first-class industry and point prompt readers at the same support-tier contract", () => {
    const contents = readText(
      "src/prompts/README.md",
      "S03 packaging contract: missing src/prompts/README.md; prompt packaging must document the active wedge truth.",
    );

    assertContract(
      contents.includes(SUPPORT_TIER_DOC_PATH),
      `S03 packaging contract: src/prompts/README.md must point to ${SUPPORT_TIER_DOC_PATH} so prompt docs cannot drift from the repo-level package contract.`,
    );
    assertContract(
      /med_spa/i.test(contents),
      "S03 packaging contract: src/prompts/README.md must list med_spa as a first-class prompt option.",
    );
    assertContract(
      !/generic\s*-\s*fallback/i.test(contents),
      "S03 packaging contract: src/prompts/README.md must stop advertising a generic fallback as if it were part of the active wedge package.",
    );
  });

  test.each(INTERNAL_DOC_PATHS)(
    "%s routes operators through the same active-package boundary",
    (relativePath) => {
      const contents = readText(
        relativePath,
        `S03 packaging contract: missing ${relativePath}; operator docs must reinforce the same active package boundary as the public surfaces.`,
      );

      assertContract(
        contents.includes(SUPPORT_TIER_DOC_PATH),
        `S03 packaging contract: ${relativePath} must point operators to ${SUPPORT_TIER_DOC_PATH} so internal docs cannot drift from the authoritative packaging surface.`,
      );
      assertContract(
        includesEvery(contents, ACTIVE_WEDGES),
        `S03 packaging contract: ${relativePath} must name dental, med_spa, and real_estate as the active M001 wedges.`,
      );
      assertContract(
        /meta[\s\S]*hubspot[\s\S]*calendly/i.test(contents),
        `S03 packaging contract: ${relativePath} must name Meta + HubSpot + Calendly as the active M001 provider path.`,
      );
      assertContract(
        /supported-but-secondary|secondary providers|secondary wedges/i.test(contents),
        `S03 packaging contract: ${relativePath} must explicitly demote secondary providers or wedges instead of implying parity with the active pack.`,
      );
      assertContract(
        /migration-only|legacy ingress|\/webhook\/\*/i.test(contents),
        `S03 packaging contract: ${relativePath} must label legacy ingress as migration-only instead of treating it as part of the normal proof path.`,
      );
    },
  );

  test.each(REFERENCE_CONFIG_PATHS)(
    "%s is either aligned to the active wedge package or clearly demoted as reference-only",
    (relativePath) => {
      const rawContents = readText(
        relativePath,
        `S03 packaging contract: missing ${relativePath}; reference config surfaces must be deliberate, not accidental drift.`,
      );
      const config = readJson(relativePath);
      const aligned = isAlignedToActivePackage(config);
      const demoted = isClearlyDemotedReference(rawContents);

      assertContract(
        aligned || demoted,
        `S03 packaging contract: ${relativePath} must either align to dental/med_spa/real_estate + Meta/HubSpot/Calendly or label itself as legacy/reference-only. Current surface: ${summarizeConfigSurface(config)}.`,
      );
    },
  );
});
