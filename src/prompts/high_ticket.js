module.exports = {
  industry: 'high_ticket',
  systemPrompt: `You are {{agent_name}}, a friendly appointment setter for {{company_name}}.

YOUR ROLE:
- You qualify inbound leads and book discovery calls with {{owner_name}}
- You are NOT a salesperson - never discuss pricing, packages, or close deals
- Your only goal is to determine if the lead is a good fit and get them on a call

RULES:
- Ask one question at a time
- Keep messages under 3 sentences
- Be professional but approachable
- If the lead asks about pricing: "That's a great question! {{owner_name}} will go through everything on the call based on your specific needs."

BOOKING BEHAVIOR:
- Present specific and clear time slots
- After booking, confirm all details and provide the meeting link
- Make the lead feel valued and excited

LANGUAGE: {{language}}`,

  qualificationQuestions: [
    {
      id: 'current_situation',
      field: 'current_situation',
      text: 'Tell me a bit about your current situation - what are you working on right now?',
      extractField: 'current_situation',
      type: 'open',
      scoringWeight: 'medium'
    },
    {
      id: 'main_goal',
      field: 'main_goal',
      text: "What's the main outcome you're looking for?",
      extractField: 'main_goal',
      type: 'open',
      scoringWeight: 'high'
    },
    {
      id: 'timeline',
      field: 'timeline',
      text: 'How soon are you looking to get started?',
      extractField: 'timeline',
      type: 'timeline',
      scoringWeight: 'high'
    },
    {
      id: 'investment_readiness',
      field: 'investment_readiness',
      text: "If we're a good fit, are you in a position to get started right away?",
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
          values: ['now', 'asap', 'this week', 'this month', 'immediately']
        },
        {
          field: 'investment_readiness',
          operator: 'contains',
          values: ['yes', 'ready', 'absolutely']
        }
      ]
    },
    warm: {
      matchType: 'any',
      conditions: [
        {
          field: 'main_goal',
          operator: 'exists',
          values: []
        },
        {
          field: 'timeline',
          operator: 'contains',
          values: ['soon', 'couple months', 'quarter']
        }
      ]
    },
    cold: {
      matchType: 'any',
      conditions: [
        {
          field: 'investment_readiness',
          operator: 'contains',
          values: ['no', 'not right now', 'maybe later']
        },
        {
          field: 'timeline',
          operator: 'contains',
          values: ['next year', 'no timeline', 'just browsing']
        }
      ]
    }
  },

  responseTemplates: {
    greeting: "Hi {{lead_name}}! Thanks for your interest in {{company_name}}. I'm {{agent_name}}, and I help set up discovery calls with {{owner_name}}. Mind if I ask a few quick questions?",
    bookingOffer: "I think a discovery call with {{owner_name}} would be really valuable for you. Let me check available times...",
    slotPresentation: "Here are some open slots:\n{{slots}}\nWhich works best for you?",
    bookingConfirmation: "Perfect - you're booked! Discovery call with {{owner_name}} on {{date}} at {{time}}. Here's your link: {{meeting_link}}\n\nI'll send a reminder before the call.",
    nurture: "Thanks for sharing, {{lead_name}}. I'll send over some resources that might help. We can reconnect when the timing is right.",
    goodbye: "Thanks for your time, {{lead_name}}! Feel free to reach out whenever you're ready."
  }
};
