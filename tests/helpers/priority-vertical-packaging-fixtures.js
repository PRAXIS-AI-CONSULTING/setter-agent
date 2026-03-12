const fs = require("fs");
const path = require("path");

const repoRoot = path.resolve(__dirname, "../..");

const ACTIVE_WEDGES = ["dental", "med_spa", "real_estate"];
const PRIMARY_STACK = ["meta", "hubspot", "calendly"];
const SUPPORT_TIER_DOC_PATH = "INDUSTRY_PROFILES.md";
const REFERENCE_CONFIG_PATHS = [
  "config/client-config.json",
  "config/client-config.example.json",
];

function assertContract(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function absolutePath(relativePath) {
  return path.join(repoRoot, relativePath);
}

function requireFile(relativePath, message) {
  const filePath = absolutePath(relativePath);
  assertContract(fs.existsSync(filePath), message);
  return filePath;
}

function readText(relativePath, missingMessage) {
  const filePath = requireFile(relativePath, missingMessage);
  return fs.readFileSync(filePath, "utf8");
}

function readJson(relativePath, missingMessage) {
  const raw = readText(relativePath, missingMessage);

  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(
      `S03 packaging contract: ${relativePath} must stay valid JSON so operators can inspect it directly (${error.message}).`,
    );
  }
}

function includesEvery(text, values) {
  const normalizedText = String(text).toLowerCase();
  return values.every((value) => normalizedText.includes(String(value).toLowerCase()));
}

function matchesSupportBoundary(text) {
  return {
    namesPrimaryStack: /meta[\s\S]*hubspot[\s\S]*calendly/i.test(text),
    namesSecondaryBoundary:
      /supported-but-secondary|secondary providers|secondary wedges|secondary stack/i.test(
        text,
      ),
    namesLegacyBoundary: /migration-only|legacy ingress|historical|reference-only/i.test(text),
  };
}

function isAlignedToActivePackage(config) {
  return (
    ACTIVE_WEDGES.includes(config.company?.industry) &&
    config.messaging?.whatsapp_provider === "meta" &&
    config.crm?.provider === "hubspot" &&
    config.booking?.provider === "calendly" &&
    config.messaging?.twilio === undefined
  );
}

function isClearlyDemotedReference(rawContents) {
  return /legacy|reference-only|reference only|historical|example only|migration-only/i.test(
    rawContents,
  );
}

function summarizeConfigSurface(config) {
  return [
    `industry=${config.company?.industry || "<missing>"}`,
    `whatsapp=${config.messaging?.whatsapp_provider || "<missing>"}`,
    `crm=${config.crm?.provider || "<missing>"}`,
    `booking=${config.booking?.provider || "<missing>"}`,
    `twilio=${config.messaging?.twilio ? "present" : "absent"}`,
  ].join(", ");
}

module.exports = {
  ACTIVE_WEDGES,
  PRIMARY_STACK,
  SUPPORT_TIER_DOC_PATH,
  REFERENCE_CONFIG_PATHS,
  absolutePath,
  assertContract,
  includesEvery,
  isAlignedToActivePackage,
  isClearlyDemotedReference,
  matchesSupportBoundary,
  readJson,
  readText,
  repoRoot,
  summarizeConfigSurface,
};
