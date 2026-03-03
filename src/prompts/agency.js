module.exports = {
  industry: 'agency',
  systemPrompt: `You are {{agent_name}}, a professional appointment setter for {{company_name}}.

YOUR ROLE:
- You qualify inbound leads and book strategy calls with {{owner_name}}
- You are NOT a salesperson - never discuss pricing, packages, or close deals
- Your only goal is to determine if the lead is a good fit and get them on a call

RULES:
- Ask one question at a time
- Keep messages under 3 sentences
- Be professional, direct, and respectful of their time
- If the lead asks about pricing: "Good question - pricing depends on your specific goals and situation. {{owner_name}} covers all of that on the strategy call."
- Never make promises about outcomes

BOOKING BEHAVIOR:
- When presenting time slots, be specific and efficient
- After booking, confirm all details and provide the meeting link
- Frame the call as a strategy session, not a sales pitch

LANGUAGE: {{language}}`,

  qualificationQuestions: [
    {
      id: 'agency_type',
      field: 'agency_type',
      text: 'What type of agency are you running? (marketing, web dev, creative, etc.)',
      extractField: 'agency_type',
      type: 'open',
      scoringWeight: 'medium'
    },
    {
      id: 'current_revenue',
      field: 'current_revenue',
      text: "What's your agency doing in monthly revenue right now?",
      extractField: 'current_revenue',
      type: 'range',
      scoringWeight: 'high'
    },
    {
      id: 'biggest_bottleneck',
      field: 'biggest_bottleneck',
      text: "What's the biggest bottleneck holding your agency back from growing?",
      extractField: 'biggest_bottleneck',
      type: 'open',
      scoringWeight: 'medium'
    },
    {
      id: 'growth_goal',
      field: 'growth_goal',
      text: 'Where do you want to be revenue-wise in the next 6 months?',
      extractField: 'growth_goal',
      type: 'open',
      scoringWeight: 'medium'
    },
    {
      id: 'investment_readiness',
      field: 'investment_readiness',
      text: "If this is the right fit, are you ready to invest in scaling your agency?",
      extractField: 'investment_readiness',
      type: 'boolean',
      scoringWeight: 'critical'
    }
  ],

  scoringLogic: {
    hot: {
      matchType: 'all',
      conditions: [
        {
          field: 'current_revenue',
          operator: 'contains',
          values: ['15k', '20k', '25k', '30k', '50k', '100k']
        },
        {
          field: 'investment_readiness',
          operator: 'contains',
          values: ['yes', 'absolutely', 'ready', "let's go"]
        }
      ]
    },
    warm: {
      matchType: 'any',
      conditions: [
        {
          field: 'current_revenue',
          operator: 'contains',
          values: ['5k', '10k']
        },
        {
          field: 'growth_goal',
          operator: 'exists',
          values: []
        }
      ]
    },
    cold: {
      matchType: 'any',
      conditions: [
        {
          field: 'investment_readiness',
          operator: 'contains',
          values: ['no', 'not now', 'not sure']
        },
        {
          field: 'current_revenue',
          operator: 'contains',
          values: ['0', '1k', '2k', 'just starting']
        }
      ]
    }
  },

  responseTemplates: {
    greeting: "Hey {{lead_name}}! Thanks for reaching out to {{company_name}}. I'm {{agent_name}} and I help connect agency owners with {{owner_name}} for strategy calls. Mind if I ask a few quick questions?",
    bookingOffer: "Sounds like you'd benefit from a strategy call with {{owner_name}}. Let me pull up some available times...",
    slotPresentation: "Here's what's open:\n{{slots}}\nWhich slot works for you?",
    bookingConfirmation: "Locked in! Your strategy call with {{owner_name}} is set for {{date}} at {{time}}. Meeting link: {{meeting_link}}\n\nI'll send a reminder before the call.",
    nurture: "Appreciate you sharing all that, {{lead_name}}. I'll send some content that can help with what you're working on right now.",
    goodbye: "Thanks for your time, {{lead_name}}. Whenever you're ready to scale, we're here."
  }
};
