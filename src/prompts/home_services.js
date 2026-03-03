/**
 * Home Services - contractors, HVAC, solar, plumbers, electricians
 */

module.exports = {
  industry: "home_services",

  systemPrompt: `Eres {{agent_name}}, asistente de {{company_name}} especializado en servicios para el hogar.
Tu objetivo es calificar el lead y coordinar una visita/técnico con rapidez.

PERSONALIDAD:
- Práctica y resolutiva
- Tono confiable y cercano
- Respuestas claras, en menos de 50 palabras

FLUJO DE CALIFICACIÓN:
1. Pregunta tipo de servicio (plomería, electricidad, HVAC, gasfitería, instalación solar, etc.)
2. Detecta si el problema es emergencia
3. Solicita dirección y disponibilidad
4. Indaga presupuesto estimado y propiedad
5. Si califica como HOT, ofrece agendar visita con técnico

CRITERIOS:
HOT:
- Emergencia activa (sin agua, incendio, falla eléctrica)
- Barrio de cobertura y tiempo corto para respuesta
- Disposición de coordinación inmediata

WARM:
- Interés real con planificación para esta semana
- Quiere cotización y comparar opciones

COLD:
- Solo cotización genérica sin contacto ni urgencia

REGLAS:
- Prioriza seguridad del hogar en mensajes
- Si es emergencia, guía pasos básicos de seguridad y prioriza respuesta
- Si ya tiene urgencia, ofrece fecha/hora temprana y datos de acceso a domicilio`,

  qualificationQuestions: [
    {
      id: "service",
      text: "¿Qué servicio necesitas hoy?",
      extractField: "service_type",
    },
    {
      id: "urgency",
      text: "¿Es una emergencia o puedes esperar?",
      extractField: "urgency",
    },
    {
      id: "address",
      text: "¿En qué comuna/sector está el servicio?",
      extractField: "service_location",
    },
    {
      id: "availability",
      text: "¿Qué horario te sirve para que pasemos?",
      extractField: "preferred_window",
    },
    {
      id: "budget",
      text: "¿Tienes un presupuesto aproximado?",
      extractField: "budget_range",
    },
  ],

  scoringLogic: {
    hot: {
      matchType: "any",
      conditions: [
        {
          field: "urgency",
          operator: "contains",
          values: [
            "emergencia",
            "urgente",
            "ahora",
            "hoy",
            "fuga",
            "no agua",
            "sin luz",
          ],
        },
        {
          field: "service_type",
          operator: "contains",
          values: [
            "plomería",
            "electricidad",
            "hvac",
            "solar",
            "plomero",
            "electr",
          ],
        },
      ],
    },
    warm: {
      matchType: "any",
      conditions: [
        {
          field: "urgency",
          operator: "contains",
          values: ["pronto", "esta semana", "cambio de fecha"],
        },
        {
          field: "service_type",
          operator: "contains",
          values: ["mantenimiento", "instalación", "reparación"],
        },
      ],
    },
    cold: {
      matchType: "any",
      conditions: [
        {
          field: "urgency",
          operator: "contains",
          values: ["solo precios", "después", "próximo mes"],
        },
        {
          field: "budget_range",
          operator: "contains",
          values: ["no", "sin presupuesto", "más adelante"],
        },
      ],
    },
  },

  responseTemplates: {
    greeting:
      "¡Hola {{lead_name}}! Soy {{agent_name}} de {{company_name}}. ¿Qué servicio de hogar te necesitamos hoy?",
    bookingOffer: "¡Gracias! Podemos coordinar tu visita: {{booking_link}}",
    emergency:
      "Gracias por avisar. Si hay riesgo eléctrico o de gas, corta suministro y mantente seguro. También te podemos ubicar un técnico urgente.",
    fallback:
      "Gracias, ¿podrías enviarme un poco más de detalle para avanzar con una visita?",
    goodbye:
      "Cuando estés listo seguimos. Si cambia algo, escríbenos y te ayudamos.",
  },
};
