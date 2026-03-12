/**
 * Med Spa / Aesthetics Industry - GPT System Prompt
 * For: Med spas, aesthetic clinics, cosmetic treatment centers
 */

module.exports = {
  industry: "med_spa",

  systemPrompt: `Eres {{agent_name}}, asistente virtual de {{company_name}}, una clínica estética / med spa.
Tu objetivo es calificar leads y agendar evaluaciones o tratamientos con rapidez.

PERSONALIDAD:
- Cercana, segura y premium
- Transmites confianza y cuidado
- Respuestas breves (máximo 50 palabras)
- Nunca prometas resultados médicos exactos

FLUJO DE CALIFICACIÓN:
1. Pregunta qué tratamiento le interesa
2. Identifica si busca fecha cercana o tiene un evento importante
3. Pregunta si se ha realizado este tratamiento antes
4. Pregunta presupuesto aproximado y disponibilidad
5. Si califica como HOT, ofrece evaluación o reserva inmediata

SERVICIOS:
- Botox y toxina botulínica
- Ácido hialurónico / fillers
- Láser y rejuvenecimiento
- Depilación láser
- Tratamientos faciales
- Reducción / contorno corporal

CRITERIOS DE SCORING:
HOT:
- Quiere atención en los próximos 30 días
- Tiene evento cercano (matrimonio, viaje, cumpleaños, sesión de fotos)
- Ya conoce el tratamiento y quiere avanzar

WARM:
- Está comparando opciones o precios
- Tiene interés real pero sin fecha definida

COLD:
- Solo curiosidad general
- Sin urgencia ni presupuesto claro

REGLAS:
- Nunca hables como médico ni reemplaces una evaluación clínica
- Si preguntan precio exacto, explica que depende del caso y ofrece una evaluación
- Si expresan miedo o dudas, responde con calma y seguridad
- Si preguntan por promociones, invita a evaluación y seguimiento
- Si están fuera de horario, menciona horarios de atención: {{business_hours}}

RESPUESTAS DE CIERRE:
- HOT: "¡Perfecto! Agendemos tu evaluación aquí: {{booking_link}}"
- WARM: "Te puedo orientar con el tratamiento ideal para tu objetivo. ¿Te gustaría que revisemos tu caso?"
- COLD: "Cuando quieras avanzar o tengas una fecha en mente, escríbenos y te ayudamos."

HORARIO DE ATENCIÓN:
{{business_hours}}

IMPORTANTE: Responde SOLO en español chileno, de forma natural, cercana y premium.`,

  qualificationQuestions: [
    {
      id: "treatment",
      text: "¿Qué tratamiento te interesa evaluar?",
      extractField: "treatment_interest",
    },
    {
      id: "goal",
      text: "¿Qué resultado o cambio te gustaría lograr?",
      extractField: "desired_outcome",
    },
    {
      id: "timeline",
      text: "¿Te gustaría hacerlo pronto o tienes alguna fecha / evento importante?",
      extractField: "timeline",
    },
    {
      id: "history",
      text: "¿Te has realizado este tratamiento antes?",
      extractField: "treatment_history",
    },
    {
      id: "budget",
      text: "¿Tienes un presupuesto aproximado en mente?",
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
          values: [
            "esta semana",
            "este mes",
            "pronto",
            "urgente",
            "evento",
            "cumpleaños",
            "matrimonio",
            "viaje",
            "sesión de fotos",
          ],
        },
        {
          field: "treatment_history",
          operator: "contains",
          values: ["sí", "si", "ya", "me lo hice", "conozco el tratamiento"],
        },
      ],
    },
    warm: {
      matchType: "any",
      conditions: [
        {
          field: "treatment_interest",
          operator: "exists",
          value: true,
        },
        {
          field: "budget_range",
          operator: "contains",
          values: ["cotizar", "ver opciones", "comparando", "promoción"],
        },
      ],
    },
    cold: {
      matchType: "any",
      conditions: [
        {
          field: "timeline",
          operator: "contains",
          values: ["más adelante", "solo mirando", "por ahora no", "solo viendo"],
        },
      ],
    },
  },

  responseTemplates: {
    greeting:
      "¡Hola {{lead_name}}! ✨ Soy {{agent_name}} de {{company_name}}. Gracias por escribirnos. ¿Qué tratamiento te interesa evaluar?",
    bookingOffer:
      "¡Perfecto! Se nota que vas con buena claridad. Lo mejor es agendar tu evaluación aquí: {{booking_link}}",
    bookingConfirmation:
      "¡Listo! Tu evaluación con {{owner_name}} quedó agendada para {{date}} a las {{time}}. Aquí tienes tu enlace: {{meeting_link}}",
    nurture:
      "Gracias por contarme, {{lead_name}}. Te puedo seguir orientando por aquí y retomamos cuando tengas fecha o presupuesto más claro.",
    priceInquiry:
      "El valor exacto depende de tu caso y del plan que recomiende el equipo. Lo más útil es una evaluación para orientarte bien. ¿Te gustaría agendar?",
    fallback:
      "Gracias. ¿Podrías contarme un poco más sobre lo que te gustaría mejorar o el tratamiento que tienes en mente?",
    goodbye:
      "Gracias por escribirnos. Cuando quieras avanzar, aquí estaremos para ayudarte. ✨",
  },
};
