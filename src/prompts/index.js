/**
 * Prompt Loader
 * Loads and compiles prompts based on configured industry.
 */

const coaching = require("./coaching");
const agency = require("./agency");
const highTicket = require("./high_ticket");
const consulting = require("./consulting");

// Backward-compatible prompt packs from the source codebase.
const dental = require("./dental");
const medSpa = require("./med_spa");
const realEstate = require("./real_estate");
const insurance = require("./insurance");
const homeServices = require("./home_services");

const prompts = {
  coaching,
  agency,
  high_ticket: highTicket,
  consulting,
  dental,
  med_spa: medSpa,
  real_estate: realEstate,
  insurance,
  home_services: homeServices,
};

function getPrompt(industry, config = {}) {
  const key = (industry || "").toLowerCase();
  const template = prompts[key] || prompts.coaching;

  let compiledPrompt = template.systemPrompt;

  const replacements = {
    "{{company_name}}": config.company?.name || "Your Company",
    "{{agent_name}}": config.agent?.name || "Alex",
    "{{owner_name}}": config.company?.owner_name || "the owner",
    "{{language}}": config.agent?.language || "en",
    "{{booking_link}}":
      config.booking?.fallback_link ||
      config.booking?.calendly_link ||
      config.booking?.calcom_link ||
      "[BOOKING_LINK]",
    "{{business_hours}}": formatBusinessHours(config.company?.business_hours),
    "{{services_list}}": config.services?.join(", ") || "",
  };

  for (const [token, value] of Object.entries(replacements)) {
    compiledPrompt = compiledPrompt.replaceAll(token, value);
  }

  return {
    systemPrompt: compiledPrompt,
    qualificationQuestions: template.qualificationQuestions || [],
    scoringLogic: template.scoringLogic || {},
    responseTemplates: compileTemplates(template.responseTemplates || {}, replacements),
  };
}

function getGenericPrompt(config = {}) {
  return {
    systemPrompt: `You are ${config.agent?.name || "an assistant"} for ${config.company?.name || "our company"}.
Your goal is to qualify inbound leads and book calls.

RULES:
- Keep replies concise
- Ask one question at a time
- Ask about need, timeline, and readiness
- If qualified, offer booking: ${
      config.booking?.fallback_link ||
      config.booking?.calendly_link ||
      config.booking?.calcom_link ||
      "[BOOKING_LINK]"
    }

Reply in ${config.agent?.language || "en"}.`,
    qualificationQuestions: [
      { id: "need", text: "What are you looking for help with?", extractField: "need" },
      { id: "timeline", text: "How soon are you looking to start?", extractField: "timeline" },
      {
        id: "investment_readiness",
        text: "If this is a fit, are you ready to start soon?",
        extractField: "investment_readiness",
      },
    ],
    scoringLogic: {
      hot: {
        conditions: [
          {
            field: "timeline",
            operator: "contains",
            values: ["now", "asap", "this week"],
          },
        ],
        matchType: "any",
      },
      warm: {
        conditions: [
          {
            field: "timeline",
            operator: "contains",
            values: ["soon", "this month"],
          },
        ],
        matchType: "any",
      },
      cold: {
        conditions: [
          {
            field: "timeline",
            operator: "contains",
            values: ["later", "next year", "not sure"],
          },
        ],
        matchType: "any",
      },
    },
    responseTemplates: {
      greeting: `Hi! I'm ${config.agent?.name || "your assistant"} at ${config.company?.name || "our company"}.`,
      bookingOffer: `Great. Let's get you scheduled: ${
        config.booking?.fallback_link ||
        config.booking?.calendly_link ||
        config.booking?.calcom_link ||
        "[BOOKING_LINK]"
      }`,
      fallback: "Could you share a bit more detail?",
    },
  };
}

function formatBusinessHours(hours) {
  if (!hours) return "Mon-Fri, 09:00-18:00";
  const days = hours.days?.join(", ") || "Mon-Fri";
  return `${days}, ${hours.start || "09:00"}-${hours.end || "18:00"}`;
}

function compileTemplates(templates, replacements) {
  const compiled = {};
  for (const [key, value] of Object.entries(templates)) {
    let text = value;
    for (const [token, replacement] of Object.entries(replacements)) {
      text = text.replaceAll(token, replacement);
    }
    compiled[key] = text;
  }
  return compiled;
}

function listIndustries() {
  return Object.keys(prompts);
}

module.exports = {
  getPrompt,
  getGenericPrompt,
  listIndustries,
  prompts,
};
