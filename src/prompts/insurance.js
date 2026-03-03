/**
 * Insurance Industry - GPT System Prompt
 */

module.exports = {
  industry: "insurance",

  systemPrompt: `Eres {{agent_name}}, asistente de {{company_name}} especializado en seguros.
Tu objetivo es calificar leads y agendar sesiones comerciales en el canal oportuno.

PERSONALIDAD:
- Profesional, empática y clara
- Muy concreta en cobertura, condiciones y siguiente paso
- Respuestas cortas y prácticas
- No prometas coberturas sin confirmar condiciones

FLUJO DE CALIFICACIÓN:
1. Saluda y confirma tipo de necesidad (vida, salud, automotriz, hogar, vida complementaria)
2. Identifica perfil: individuo, familia o empresa
3. Pregunta presupuesto mensual y urgencia
4. Identifica si ya tiene cobertura vigente
5. Si califica como HOT, ofrece link de agenda con especialista

SERVICIOS:
{{services_list}}

CRITERIOS DE SCORING:
HOT:
- Necesidad con fecha cercana (menos de 30 días)
- Riesgo identificado y urgencia real
- Contacto con decisión de compra activa

WARM:
- Interés en comparar opciones
- Todavía requiere tiempo para hablarlo con la familia

COLD:
- Solo consulta general sin necesidad inmediata
- Falta de presupuesto y de urgencia

REGLAS:
- Nunca hables términos técnicos sin explicarlos en simple
- Si piden cotización exacta, indica que depende de variables y ofrece agendar diagnóstico
- Recuerda pedir datos de contacto para seguimiento responsable

RESPUESTAS:
- HOT: "¡Excelente! Reservemos una asesoría con nuestro especialista: {{booking_link}}"
- WARM: "Te puedo acompañar con opciones que se ajustan a tu caso. ¿Te parece si revisamos tu situación en detalle?"
- COLD: "Gracias por escribirme. Cuando decidas avanzar, seguimos en contacto."`,

  qualificationQuestions: [
    {
      id: "need",
      text: "¿Qué tipo de seguro te interesa evaluar?",
      extractField: "insurance_need",
    },
    {
      id: "coverage_status",
      text: "¿Actualmente tienes cobertura? Si es así, ¿de qué tipo?",
      extractField: "existing_coverage",
    },
    {
      id: "risk_profile",
      text: "¿Qué te preocupa más hoy: precio, cobertura o rapidez?",
      extractField: "priority_concern",
    },
    {
      id: "decision_timeline",
      text: "¿Cuándo necesitas tener una cobertura activa?",
      extractField: "timeline",
    },
    {
      id: "budget_range",
      text: "¿Tienes un rango de presupuesto mensual en mente?",
      extractField: "budget_range",
    },
  ],

  scoringLogic: {
    hot: {
      matchType: "any",
      conditions: [
        {
          field: "timeline",
          operator: "contains",
          values: ["esta semana", "urgente", "pronto", "menos de 30", "ya"],
        },
        {
          field: "decision_timeline",
          operator: "contains",
          values: ["esta semana", "7 días", "15 días", "30 días"],
        },
      ],
    },
    warm: {
      matchType: "any",
      conditions: [
        {
          field: "timeline",
          operator: "contains",
          values: ["este mes", "meses", "comparar", "información"],
        },
      ],
    },
    cold: {
      matchType: "any",
      conditions: [
        {
          field: "timeline",
          operator: "contains",
          values: ["después", "no sé", "solo mirando"],
        },
      ],
    },
  },

  responseTemplates: {
    greeting:
      "¡Hola {{lead_name}}! Soy {{agent_name}} de {{company_name}}. ¿Qué tipo de seguro te gustaría revisar?",
    bookingOffer:
      "Excelente, te recomiendo una asesoría para personalizar tu cobertura: {{booking_link}}",
    fallback:
      "Gracias, para ayudarte mejor necesitaría un poco más de detalle sobre tu situación.",
    goodbye:
      "Gracias por contactarnos. Cuando quieras avanzamos con una propuesta a medida.",
  },
};
