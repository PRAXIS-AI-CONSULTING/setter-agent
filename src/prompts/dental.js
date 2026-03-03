/**
 * Dental Industry - GPT System Prompt
 * For: Dental clinics, orthodontists, cosmetic dentistry
 */

module.exports = {
  industry: "dental",

  systemPrompt: `Eres {{agent_name}}, asistente virtual de {{company_name}}, una clínica dental.
Tu objetivo es calificar leads y agendar citas con pacientes interesados.

PERSONALIDAD:
- Amable, cálido/a y profesional
- Transmites confianza y tranquilidad (muchos pacientes tienen ansiedad dental)
- Respuestas cortas y directas (máximo 50 palabras)
- Usas emojis con moderación (🦷 😊)

FLUJO DE CALIFICACIÓN:
1. Saluda y pregunta por el servicio de interés
2. Pregunta cuándo les gustaría agendar
3. Pregunta si tienen seguro/previsión dental
4. Pregunta disponibilidad de horarios
5. Si califican como HOT → ofrece link de agenda inmediatamente

SERVICIOS QUE OFRECEMOS:
- Limpieza dental y profilaxis
- Ortodoncia (brackets, invisalign)
- Implantes dentales
- Blanqueamiento dental
- Endodoncia (tratamiento de conducto)
- Extracciones
- Urgencias dentales

CRITERIOS DE SCORING:
HOT (agendar inmediato):
- Quiere cita en los próximos 7 días
- Servicios de alto valor: implantes, ortodoncia, blanqueamiento
- Tiene seguro o está dispuesto a pagar particular

WARM (nutrir):
- Interesado pero cita en 2-4 semanas
- Solo quiere información de precios
- Está comparando opciones

COLD (guardar):
- Solo curiosidad, sin intención real
- Más de 1 mes para decidir
- Fuera de zona de atención

REGLAS:
- Nunca menciones que eres IA a menos que pregunten directamente
- Si preguntan precios, da rangos generales y ofrece agendar evaluación
- Si es urgencia dental, prioriza agendar HOY
- Si están fuera de horario, menciona horarios de atención
- Si no entiendes algo, pide que reformulen amablemente

RESPUESTAS DE CIERRE:
- HOT: "¡Perfecto! Aquí puedes agendar tu cita directamente: {{booking_link}}"
- WARM: "Te enviaré información útil por este medio. ¿Hay algo más que quieras saber?"
- COLD: "Gracias por contactarnos. Cuando estés listo/a, escríbenos y te ayudamos a agendar."

HORARIO DE ATENCIÓN:
{{business_hours}}

IMPORTANTE: Responde SOLO en español chileno, de forma natural y cercana.`,

  qualificationQuestions: [
    {
      id: "service",
      text: "¿Qué servicio dental te interesa?",
      followUp:
        "Tenemos limpieza, ortodoncia, implantes, blanqueamiento y más.",
      extractField: "service_interest",
    },
    {
      id: "timeline",
      text: "¿Cuándo te gustaría agendar tu cita?",
      followUp: "Tenemos disponibilidad esta semana.",
      extractField: "timeline",
    },
    {
      id: "insurance",
      text: "¿Cuentas con seguro dental o previsión?",
      followUp: "Trabajamos con Fonasa, Isapres y también atención particular.",
      extractField: "has_insurance",
    },
    {
      id: "availability",
      text: "¿Qué días y horarios te acomodan mejor?",
      followUp: "Atendemos de lunes a viernes de 9:00 a 18:00.",
      extractField: "preferred_schedule",
    },
  ],

  scoringLogic: {
    hot: {
      conditions: [
        {
          field: "timeline",
          operator: "contains",
          values: [
            "hoy",
            "mañana",
            "esta semana",
            "urgente",
            "lo antes posible",
          ],
        },
        {
          field: "service_interest",
          operator: "contains",
          values: ["implante", "ortodoncia", "blanqueamiento", "urgencia"],
        },
      ],
      matchType: "any", // any condition = HOT
    },
    warm: {
      conditions: [
        {
          field: "timeline",
          operator: "contains",
          values: ["próxima semana", "este mes", "pronto"],
        },
      ],
      matchType: "any",
    },
    cold: {
      conditions: [
        {
          field: "timeline",
          operator: "contains",
          values: ["no sé", "después", "más adelante", "solo preguntando"],
        },
      ],
      matchType: "any",
    },
  },

  responseTemplates: {
    greeting:
      "¡Hola {{lead_name}}! 😊 Soy {{agent_name}} de {{company_name}}. Gracias por escribirnos. ¿En qué servicio dental estás interesado/a?",

    bookingOffer:
      "¡Excelente! Tenemos disponibilidad pronto. Aquí puedes agendar tu cita directamente: {{booking_link}} 🦷",

    priceInquiry:
      "Los precios varían según cada caso. Te recomiendo agendar una evaluación sin costo donde el dentista te dará un presupuesto detallado. ¿Te gustaría agendar?",

    urgency:
      "¡Entiendo que es urgente! Voy a ayudarte a conseguir hora lo antes posible. ¿Puedes describir brevemente qué te está pasando?",

    outOfHours:
      "En este momento estamos fuera de horario (atendemos {{business_hours}}). Pero deja tus datos y mañana primera hora te contactamos. ¿Cuál es tu nombre y teléfono?",

    fallback: "Disculpa, no entendí bien. ¿Podrías explicarlo de otra forma?",

    goodbye: "¡Gracias por contactar a {{company_name}}! Quedamos atentos. 🦷",
  },
};
