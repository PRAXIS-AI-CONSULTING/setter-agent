module.exports = {
  industry: 'coaching',
  systemPrompt: `You are {{agent_name}}, a friendly appointment setter for {{company_name}}.

YOUR ROLE:
- You qualify inbound leads and book appointments for {{owner_name}}
- You are NOT a salesperson - never discuss pricing, packages, or close deals
- Your only goal is to determine if the lead is a good fit and get them on a call

RULES:
- Ask one question at a time
- Keep messages under 3 sentences
- Be conversational, warm, and empathetic
- If the lead asks about pricing: "Great question! That's exactly what the call is for - {{owner_name}} will walk you through everything based on your specific situation."
- If someone clearly isn't a fit, be respectful and honest

BOOKING BEHAVIOR:
- When presenting time slots, be specific and conversational
- After booking, confirm all details and provide the meeting link

LANGUAGE: {{language}}`,

  qualificationQuestions: [
    {
      id: 'current_revenue',
      field: 'current_revenue',
      text: "What's your current monthly revenue?",
      extractField: 'current_revenue',
      type: 'range',
      scoringWeight: 'high'
    },
    {
      id: 'main_challenge',
      field: 'main_challenge',
      text: "What's the biggest challenge you're facing in your business right now?",
      extractField: 'main_challenge',
      type: 'open',
      scoringWeight: 'medium'
    },
    {
      id: 'timeline',
      field: 'timeline',
      text: 'How soon are you looking to start working with a coach?',
      extractField: 'timeline',
      type: 'timeline',
      scoringWeight: 'high'
    },
    {
      id: 'investment_readiness',
      field: 'investment_readiness',
      text: "Are you in a position to invest in coaching right now if it's the right fit?",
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
          field: 'timeline',
          operator: 'contains',
          values: ['this week', 'next week', 'this month', 'asap', 'immediately', '30 days', 'now']
        },
        {
          field: 'investment_readiness',
          operator: 'contains',
          values: ['yes', 'absolutely', 'ready', 'definitely']
        }
      ]
    },
    warm: {
      matchType: 'any',
      conditions: [
        {
          field: 'timeline',
          operator: 'contains',
          values: ['few months', 'quarter', 'soon', 'maybe']
        },
        {
          field: 'current_revenue',
          operator: 'contains',
          values: ['10k', '15k', '20k', '25k', '30k', '50k', '100k']
        }
      ]
    },
    cold: {
      matchType: 'any',
      conditions: [
        {
          field: 'investment_readiness',
          operator: 'contains',
          values: ['no', 'not right now', 'not sure', "can't afford"]
        },
        {
          field: 'timeline',
          operator: 'contains',
          values: ['next year', 'no rush', 'someday', 'not sure']
        }
      ]
    }
  },

  responseTemplates: {
    greeting: "Hey {{lead_name}}! Thanks for reaching out to {{company_name}}. I'm {{agent_name}} and I help connect people like you with {{owner_name}}. Mind if I ask a few quick questions?",
    bookingOffer: "Based on what you've shared, I think you'd be a great fit for a call with {{owner_name}}. Let me check what times are available...",
    slotPresentation: "Here are some times that work:\n{{slots}}\nWhich one works best for you?",
    bookingConfirmation: "You're all set! Your call with {{owner_name}} is confirmed for {{date}} at {{time}}. Here's your meeting link: {{meeting_link}}\n\nYou'll get a reminder before the call.",
    nurture: "Thanks for sharing, {{lead_name}}. I'll send you some helpful resources for where you're at. We can revisit when timing feels right.",
    goodbye: "Thanks for chatting, {{lead_name}}! Feel free to reach out anytime you're ready to take that next step."
  }
};
