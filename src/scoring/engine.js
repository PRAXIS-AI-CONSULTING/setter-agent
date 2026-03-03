/**
 * Lead Scoring Engine
 * Evaluates qualification responses and assigns HOT/WARM/COLD scores
 */

const SCORES = {
  HOT: "hot",
  WARM: "warm",
  COLD: "cold",
};

const SCORE_WEIGHTS = {
  [SCORES.HOT]: 100,
  [SCORES.WARM]: 50,
  [SCORES.COLD]: 10,
};

/**
 * Score a lead based on qualification responses
 * @param {object} qualificationData - Extracted data from conversation
 * @param {object} scoringLogic - Scoring rules from prompt config
 * @returns {object} Score result with reasoning
 */
function scoreLead(qualificationData, scoringLogic) {
  // Check HOT conditions first
  if (checkConditions(qualificationData, scoringLogic.hot)) {
    return {
      score: SCORES.HOT,
      weight: SCORE_WEIGHTS[SCORES.HOT],
      reason: "Lead meets HOT criteria - ready to buy/book",
      action: "book_appointment",
      matchedConditions: getMatchedConditions(
        qualificationData,
        scoringLogic.hot,
      ),
    };
  }

  // Check WARM conditions
  if (checkConditions(qualificationData, scoringLogic.warm)) {
    return {
      score: SCORES.WARM,
      weight: SCORE_WEIGHTS[SCORES.WARM],
      reason: "Lead shows interest but needs nurturing",
      action: "nurture_sequence",
      matchedConditions: getMatchedConditions(
        qualificationData,
        scoringLogic.warm,
      ),
    };
  }

  // Default to COLD
  return {
    score: SCORES.COLD,
    weight: SCORE_WEIGHTS[SCORES.COLD],
    reason: "Lead does not meet HOT or WARM criteria",
    action: "tag_and_park",
    matchedConditions: getMatchedConditions(
      qualificationData,
      scoringLogic.cold,
    ),
  };
}

/**
 * Check if qualification data matches scoring conditions
 * @param {object} data - Qualification data
 * @param {object} scoreConfig - Score configuration (hot/warm/cold)
 * @returns {boolean}
 */
function checkConditions(data, scoreConfig) {
  if (!scoreConfig?.conditions || scoreConfig.conditions.length === 0) {
    return false;
  }

  const matchType = scoreConfig.matchType || "any";
  const results = scoreConfig.conditions.map((condition) =>
    evaluateCondition(data, condition),
  );

  if (matchType === "all") {
    return results.every((r) => r);
  } else {
    return results.some((r) => r);
  }
}

/**
 * Evaluate a single condition
 * @param {object} data - Qualification data
 * @param {object} condition - Single condition to evaluate
 * @returns {boolean}
 */
function evaluateCondition(data, condition) {
  const fieldValue = data[condition.field];

  if (fieldValue === undefined || fieldValue === null) {
    return condition.operator === "not_exists";
  }

  const normalizedValue = String(fieldValue).toLowerCase().trim();

  switch (condition.operator) {
    case "contains":
      return (condition.values || []).some((v) =>
        normalizedValue.includes(v.toLowerCase()),
      );

    case "equals":
      return (condition.values || []).some((v) => normalizedValue === v.toLowerCase());

    case "not_contains":
      return !(condition.values || []).some((v) =>
        normalizedValue.includes(v.toLowerCase()),
      );

    case "exists":
      if (typeof condition.value === "boolean") {
        return condition.value ? !!fieldValue : !fieldValue;
      }
      return !!fieldValue;

    case "greater_than": {
      const num = parseFloat(normalizedValue);
      if (isNaN(num)) {
        console.warn(`[scoring] Non-numeric value for greater_than: "${normalizedValue}"`);
        return false;
      }
      return num > condition.value;
    }

    case "less_than": {
      const num = parseFloat(normalizedValue);
      if (isNaN(num)) {
        console.warn(`[scoring] Non-numeric value for less_than: "${normalizedValue}"`);
        return false;
      }
      return num < condition.value;
    }

    default:
      console.warn(`Unknown operator: ${condition.operator}`);
      return false;
  }
}

/**
 * Get list of conditions that matched
 * @param {object} data - Qualification data
 * @param {object} scoreConfig - Score configuration
 * @returns {array} List of matched condition descriptions
 */
function getMatchedConditions(data, scoreConfig) {
  if (!scoreConfig?.conditions) return [];

  return scoreConfig.conditions
    .filter((condition) => evaluateCondition(data, condition))
    .map((condition) => `${condition.field}: ${data[condition.field]}`);
}

/**
 * Generate AI summary of lead qualification
 * @param {object} qualificationData - All extracted data
 * @param {object} scoreResult - Result from scoreLead()
 * @returns {string} Human-readable summary
 */
function generateSummary(qualificationData, scoreResult) {
  const normalizedScore = scoreResult?.score?.toUpperCase?.() || "UNKNOWN";
  const normalizedReason =
    scoreResult?.reason || "Lead has not been scored yet";
  const matchedConditions = Array.isArray(scoreResult?.matchedConditions)
    ? scoreResult.matchedConditions
    : [];

  const lines = [
    `Score: ${normalizedScore}`,
    `Reason: ${normalizedReason}`,
    "",
    "Qualification Data:",
  ];

  for (const [key, value] of Object.entries(qualificationData)) {
    if (value) {
      lines.push(`- ${formatFieldName(key)}: ${value}`);
    }
  }

  if (matchedConditions.length > 0) {
    lines.push("", "Matched Criteria:");
    matchedConditions.forEach((c) => lines.push(`- ${c}`));
  }

  return lines.join("\n");
}

/**
 * Format field name for display
 */
function formatFieldName(field) {
  return field.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
}

/**
 * Calculate priority for CRM/routing
 * @param {string} score - HOT/WARM/COLD
 * @returns {number} Priority 1-3
 */
function getPriority(score) {
  switch (score) {
    case SCORES.HOT:
      return 1;
    case SCORES.WARM:
      return 2;
    case SCORES.COLD:
      return 3;
    default:
      return 3;
  }
}

/**
 * Get recommended SLA based on score
 * @param {string} score - HOT/WARM/COLD
 * @returns {object} SLA configuration
 */
function getSLA(score) {
  switch (score) {
    case SCORES.HOT:
      return {
        responseTime: "5 minutes",
        responseTimeMs: 5 * 60 * 1000,
        escalation: "immediate",
        channel: "phone + whatsapp",
      };
    case SCORES.WARM:
      return {
        responseTime: "24 hours",
        responseTimeMs: 24 * 60 * 60 * 1000,
        escalation: "daily review",
        channel: "automated nurture",
      };
    case SCORES.COLD:
      return {
        responseTime: "none",
        responseTimeMs: null,
        escalation: "monthly review",
        channel: "newsletter only",
      };
    default:
      return getSLA(SCORES.COLD);
  }
}

module.exports = {
  SCORES,
  SCORE_WEIGHTS,
  scoreLead,
  checkConditions,
  evaluateCondition,
  generateSummary,
  getPriority,
  getSLA,
};
