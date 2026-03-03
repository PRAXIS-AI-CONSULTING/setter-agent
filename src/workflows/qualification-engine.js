/**
 * AI Qualification Engine
 * Orchestrates qualification, scoring, booking, reminders, and nurture flow.
 */

const OpenAI = require("openai");
const {
  ConversationManager,
  CONVERSATION_STATES,
} = require("./conversation-state");
const { getPrompt } = require("../prompts");
const { scoreLead, generateSummary } = require("../scoring/engine");

class QualificationEngine {
  constructor(config = {}) {
    this.openai = config.openaiClient || new OpenAI({ apiKey: config.openaiApiKey });
    this.model = config.model || "gpt-4o-mini";
    this.conversationManager =
      config.conversationManager || new ConversationManager(config);
    this.promptConfig = getPrompt(
      config.industry || config.company?.industry || "coaching",
      config,
    );
    this.config = config;
    this.bookingManager = config.bookingManager;
    this.nurtureEngine = config.nurtureEngine;
    this.noshowHandler = config.noshowHandler;
  }

  async processMessage(phone, message, leadData = {}) {
    let conversation = await this.conversationManager.getOrCreate(phone, leadData);

    if (conversation.state === CONVERSATION_STATES.ABANDONED) {
      conversation = await this.conversationManager.createConversation(phone, leadData);
    }

    await this.conversationManager.addMessage(phone, "user", message);

    const response = await this.generateResponse(phone, message, conversation);

    if (response?.text) {
      await this.conversationManager.addMessage(phone, "assistant", response.text);
    }

    return response;
  }

  async generateResponse(phone, userMessage, conversation) {
    const state = conversation.state;

    switch (state) {
      case CONVERSATION_STATES.INIT:
        return this.handleInit(phone, userMessage, conversation);

      case CONVERSATION_STATES.QUALIFYING:
        return this.handleQualifying(phone, userMessage, conversation);

      case CONVERSATION_STATES.SCORING:
        return this.handleScoring(phone, conversation);

      case CONVERSATION_STATES.BOOKING:
        return this.handleBooking(phone, userMessage, conversation);

      case CONVERSATION_STATES.REMINDER:
        return this.handleReminder(phone, userMessage, conversation);

      case CONVERSATION_STATES.RESCHEDULED:
        return this.handleRescheduled(phone, userMessage, conversation);

      case CONVERSATION_STATES.NURTURE:
        return this.handleNurture(phone, userMessage, conversation);

      default:
        return this.handleGeneral(phone, userMessage, conversation);
    }
  }

  async handleInit(phone, _userMessage, conversation) {
    await this.conversationManager.updateState(phone, CONVERSATION_STATES.QUALIFYING);

    const greeting = this.compileTemplate(this.promptConfig.responseTemplates.greeting, {
      lead_name: conversation.leadData?.name || "",
    });

    return {
      text: greeting,
      state: CONVERSATION_STATES.QUALIFYING,
      action: "continue_qualification",
    };
  }

  async handleQualifying(phone, userMessage) {
    const currentConversation = await this.conversationManager.getConversation(phone);

    const extractedData = await this.extractQualificationData(
      userMessage,
      currentConversation,
    );

    for (const [field, value] of Object.entries(extractedData)) {
      await this.conversationManager.updateQualificationData(phone, field, value);
    }

    const updatedConversation = await this.conversationManager.getConversation(phone);
    const questionsAnswered = Object.keys(updatedConversation.qualificationData).length;
    const requiredQuestions = this.config.qualification?.max_questions || 4;

    if (
      questionsAnswered >= requiredQuestions ||
      this.hasEnoughForScoring(updatedConversation.qualificationData)
    ) {
      return this.handleScoring(phone, updatedConversation);
    }

    const nextQuestion = await this.generateNextQuestion(
      phone,
      userMessage,
      updatedConversation,
    );
    await this.conversationManager.advanceQuestion(phone);

    return {
      text: nextQuestion,
      state: CONVERSATION_STATES.QUALIFYING,
      action: "continue_qualification",
      extractedData,
    };
  }

  async handleScoring(phone, conversation) {
    const scoreResult = scoreLead(
      conversation.qualificationData,
      this.promptConfig.scoringLogic,
    );

    await this.conversationManager.setScore(phone, scoreResult);

    if (scoreResult.score === "hot") {
      await this.conversationManager.updateState(phone, CONVERSATION_STATES.BOOKING);

      if (!this.bookingManager) {
        const fallbackLink =
          this.config.booking?.fallback_link ||
          this.config.booking?.calendly_link ||
          this.config.booking?.calcom_link ||
          "";
        return {
          text: this.compileTemplate(this.promptConfig.responseTemplates.bookingOffer, {
            booking_link: fallbackLink,
          }),
          state: CONVERSATION_STATES.BOOKING,
          action: "offer_booking",
          score: scoreResult,
        };
      }

      try {
        const { slots, presentationText } = await this.bookingManager.getAvailableSlots();

        if (slots.length > 0) {
          await this.conversationManager.updateField(phone, "pendingSlots", slots);

          const bookingOffer = this.compileTemplate(
            this.promptConfig.responseTemplates.bookingOffer,
            {
              lead_name: conversation.leadData?.name || "",
            },
          );

          return {
            text: `${bookingOffer}\n\n${presentationText}`,
            state: CONVERSATION_STATES.BOOKING,
            action: "present_slots",
            score: scoreResult,
          };
        }

        const fallbackLink = this.bookingManager.getFallbackLink();
        return {
          text: `I'd love to get you on a call but I don't have open slots right now. Here's a link to find a time that works: ${fallbackLink}`,
          state: CONVERSATION_STATES.BOOKING,
          action: "fallback_link",
          score: scoreResult,
        };
      } catch (error) {
        const fallbackLink = this.bookingManager.getFallbackLink();
        return {
          text: `I'm having trouble loading availability. You can still book here: ${fallbackLink}`,
          state: CONVERSATION_STATES.BOOKING,
          action: "fallback_link",
          score: scoreResult,
        };
      }
    }

    if (scoreResult.score === "warm") {
      await this.conversationManager.updateState(phone, CONVERSATION_STATES.NURTURE);

      if (this.nurtureEngine) {
        const nurtureId = await this.nurtureEngine.startSequence(
          phone,
          "warm",
          conversation.id,
        );
        if (nurtureId) {
          await this.conversationManager.updateField(
            phone,
            "nurtureSequenceId",
            nurtureId,
          );
        }
      }

      return {
        text: this.compileTemplate(this.promptConfig.responseTemplates.nurture, {
          lead_name: conversation.leadData?.name || "",
        }),
        state: CONVERSATION_STATES.NURTURE,
        action: "nurture_started",
        score: scoreResult,
      };
    }

    if (this.nurtureEngine && this.config.nurture?.sequences?.cold) {
      await this.nurtureEngine.startSequence(phone, "cold", conversation.id);
    }

    await this.conversationManager.updateState(phone, CONVERSATION_STATES.PARKED);

    return {
      text:
        this.promptConfig.responseTemplates.goodbye ||
        "Thanks for reaching out. When the timing is right, message me again.",
      state: CONVERSATION_STATES.PARKED,
      action: "tag_and_park",
      score: scoreResult,
    };
  }

  async handleBooking(phone, userMessage, conversation) {
    const pendingSlots = conversation.pendingSlots;

    if (!pendingSlots || pendingSlots.length === 0) {
      return this.handleBookingConfirmation(phone, userMessage, conversation);
    }

    if (!this.bookingManager) {
      return {
        text: "Please use the booking link in the previous message to confirm your appointment.",
        state: CONVERSATION_STATES.BOOKING,
        action: "fallback_link",
      };
    }

    const selectedSlot = await this.bookingManager.parseSlotSelection(
      userMessage,
      pendingSlots,
    );

    if (!selectedSlot) {
      return {
        text: "Sorry, I didn't catch that. Tell me the slot number (1, 2, 3...) or the day/time.",
        state: CONVERSATION_STATES.BOOKING,
        action: "reprompt_slot",
      };
    }

    try {
      const booking = await this.bookingManager.createBooking({
        slot: selectedSlot,
        leadPhone: phone,
        leadName: conversation.leadData?.name || "Lead",
        leadEmail: conversation.leadData?.email || "",
      });

      await this.conversationManager.updateField(phone, "appointmentId", booking.appointmentId);
      await this.conversationManager.updateField(phone, "appointmentAt", booking.scheduledAt);
      await this.conversationManager.updateField(phone, "meetingLink", booking.meetingLink);
      await this.conversationManager.updateField(phone, "pendingSlots", null);
      await this.conversationManager.updateState(phone, CONVERSATION_STATES.REMINDER);

      const confirmation = this.compileTemplate(
        this.promptConfig.responseTemplates.bookingConfirmation,
        {
          lead_name: conversation.leadData?.name || "",
          date: this.formatDate(booking.scheduledAt),
          time: this.formatTime(booking.scheduledAt),
          meeting_link: booking.meetingLink,
          owner_name: this.config.company?.owner_name || "the owner",
        },
      );

      return {
        text: confirmation,
        state: CONVERSATION_STATES.REMINDER,
        action: "booked",
        booking: {
          appointmentId: booking.appointmentId,
          scheduledAt: booking.scheduledAt,
          meetingLink: booking.meetingLink,
        },
      };
    } catch (error) {
      const fallbackLink = this.bookingManager.getFallbackLink();
      return {
        text: `I'm having trouble booking that slot right now. Please use this link: ${fallbackLink}`,
        state: CONVERSATION_STATES.BOOKING,
        action: "fallback_link",
      };
    }
  }

  async handleBookingConfirmation(phone, userMessage, conversation) {
    if (this.detectBookingConfirmation(userMessage)) {
      await this.conversationManager.updateState(phone, CONVERSATION_STATES.REMINDER);
      return {
        text: this.compileTemplate(
          this.promptConfig.responseTemplates.bookingConfirmation ||
            "Awesome. You're booked. You'll get reminders before the call.",
          {
            lead_name: conversation.leadData?.name || "",
            date: this.formatDate(conversation.appointmentAt),
            time: this.formatTime(conversation.appointmentAt),
            meeting_link: conversation.meetingLink || "",
            owner_name: this.config.company?.owner_name || "the owner",
          },
        ),
        state: CONVERSATION_STATES.REMINDER,
        action: "booking_confirmed",
      };
    }

    return {
      text: "If you'd like, I can help you pick a slot right now. Tell me the number of the slot that works for you.",
      state: CONVERSATION_STATES.BOOKING,
      action: "booking_followup",
    };
  }

  async handleReminder(phone, userMessage) {
    if (this.detectRescheduleIntent(userMessage)) {
      await this.conversationManager.updateState(phone, CONVERSATION_STATES.RESCHEDULED);
      return this.presentRescheduleSlots(phone);
    }

    if (this.detectCallCompleted(userMessage)) {
      await this.conversationManager.updateState(phone, CONVERSATION_STATES.COMPLETE);
      return {
        text: "Great talking with you. If you need anything else, I'm here.",
        state: CONVERSATION_STATES.COMPLETE,
        action: "completed",
      };
    }

    return {
      text: "You're all set. I'll send reminders before your call. If you need to reschedule, just say so.",
      state: CONVERSATION_STATES.REMINDER,
      action: "awaiting_call",
    };
  }

  async presentRescheduleSlots(phone) {
    if (!this.bookingManager) {
      return {
        text: "I can help reschedule. Please use the booking link from the previous message.",
        state: CONVERSATION_STATES.RESCHEDULED,
        action: "fallback_link",
      };
    }

    const { slots, presentationText } = await this.bookingManager.getAvailableSlots();
    await this.conversationManager.updateField(phone, "pendingSlots", slots);

    return {
      text: `No problem, let's reschedule.\n\n${presentationText}`,
      state: CONVERSATION_STATES.RESCHEDULED,
      action: "reschedule_slots",
    };
  }

  async handleRescheduled(phone, userMessage, conversation) {
    if (this.noshowHandler) {
      const response = await this.noshowHandler.handleRescheduleResponse(
        phone,
        userMessage,
        conversation,
      );

      if (response?.booking) {
        return {
          text: response.text,
          state: CONVERSATION_STATES.REMINDER,
          action: "booked",
          booking: {
            appointmentId: response.booking.appointmentId,
            scheduledAt: response.booking.scheduledAt,
            meetingLink: response.booking.meetingLink,
          },
        };
      }

      return {
        text: response?.text || "Let's find another time.",
        state: CONVERSATION_STATES.RESCHEDULED,
        action: response?.action || "reschedule_reprompt",
      };
    }

    return this.handleBooking(phone, userMessage, conversation);
  }

  async handleNurture(phone, userMessage, conversation) {
    if (this.nurtureEngine) {
      await this.nurtureEngine.cancelSequence(phone);
    }

    await this.conversationManager.updateState(phone, CONVERSATION_STATES.QUALIFYING);
    return this.handleQualifying(phone, userMessage, conversation);
  }

  async handleGeneral(phone, userMessage, conversation) {
    const response = await this.generateWithGPT(phone, userMessage, conversation);
    return {
      text: response,
      state: conversation.state,
      action: "general_response",
    };
  }

  async extractQualificationData(message, conversation) {
    const questions = this.promptConfig.qualificationQuestions || [];
    const currentQuestion = questions[conversation.currentQuestionIndex];
    if (!currentQuestion) return {};

    const extractionPrompt = `Extract information from this user message related to: "${currentQuestion.text}"\n\nUser message: "${message}"\n\nReturn JSON with the field "${currentQuestion.extractField}" containing the extracted value. If no relevant information, return {}.`;

    try {
      const response = await this.openai.chat.completions.create({
        model: this.model,
        messages: [{ role: "user", content: extractionPrompt }],
        response_format: { type: "json_object" },
        max_tokens: 100,
      });

      return JSON.parse(response.choices[0].message.content || "{}");
    } catch (error) {
      console.warn(`[qualification-engine] Extraction failed for field "${currentQuestion.extractField}":`, error.message);
      return {};
    }
  }

  async generateNextQuestion(phone, userMessage, conversation) {
    const questions = this.promptConfig.qualificationQuestions || [];
    const question = questions[conversation.currentQuestionIndex];
    if (question?.text) {
      return question.text;
    }
    return this.generateWithGPT(phone, userMessage, conversation);
  }

  async generateWithGPT(phone, _userMessage, conversation) {
    const messageHistory = await this.conversationManager.getMessageHistory(phone);
    const contextMessage = this.buildContextMessage(conversation);

    try {
      const response = await this.openai.chat.completions.create({
        model: this.model,
        messages: [
          { role: "system", content: this.promptConfig.systemPrompt },
          { role: "system", content: contextMessage },
          ...messageHistory.slice(-10),
        ],
        max_tokens: 150,
        temperature: 0.7,
      });

      return response.choices[0].message.content.trim();
    } catch (error) {
      return (
        this.promptConfig.responseTemplates.fallback ||
        "Could you repeat that? I want to make sure I understand correctly."
      );
    }
  }

  buildContextMessage(conversation) {
    const questions = this.promptConfig.qualificationQuestions || [];
    const currentIndex = conversation.currentQuestionIndex;
    const answeredQuestions = Object.keys(conversation.qualificationData || {});

    let context = `CURRENT STATE: ${conversation.state}\nQUESTIONS ANSWERED: ${answeredQuestions.length}/${questions.length}`;

    if (currentIndex < questions.length) {
      context += `\nNEXT QUESTION TO ASK: ${questions[currentIndex].text}`;
    }

    if (answeredQuestions.length > 0) {
      context += "\n\nCOLLECTED DATA:";
      for (const [key, value] of Object.entries(conversation.qualificationData)) {
        context += `\n- ${key}: ${value}`;
      }
    }

    return context;
  }

  hasEnoughForScoring(qualificationData = {}) {
    return (
      Boolean(qualificationData.main_challenge) ||
      Boolean(qualificationData.need) ||
      Boolean(qualificationData.timeline)
    );
  }

  detectBookingConfirmation(message = "") {
    const normalized = message.toLowerCase();
    const keywords = [
      "booked",
      "confirmed",
      "done",
      "i booked",
      "i'm booked",
      "agend",
      "confirmado",
      "ya",
      "listo",
    ];
    return keywords.some((item) => normalized.includes(item));
  }

  detectRescheduleIntent(message = "") {
    const normalized = message.toLowerCase();
    const keywords = ["reschedule", "move", "change", "otro horario", "reagendar"];
    return keywords.some((item) => normalized.includes(item));
  }

  detectCallCompleted(message = "") {
    const normalized = message.toLowerCase();
    return ["finished", "completed", "done", "thanks", "gracias"].some((item) =>
      normalized.includes(item),
    );
  }

  compileTemplate(template, vars = {}) {
    let result = template || "";
    for (const [key, value] of Object.entries(vars)) {
      result = result.replaceAll(`{{${key}}}`, value || "");
    }
    return result;
  }

  formatDate(isoString) {
    if (!isoString) return "";
    return new Date(isoString).toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      timeZone: this.config.company?.timezone || "UTC",
    });
  }

  formatTime(isoString) {
    if (!isoString) return "";
    return new Date(isoString).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: this.config.company?.timezone || "UTC",
    });
  }

  async getSummary(phone) {
    const conversation = await this.conversationManager.getConversation(phone);
    if (!conversation) return "";

    return generateSummary(conversation.qualificationData, conversation.score || {});
  }

  async getConversation(phone) {
    return this.conversationManager.getConversation(phone);
  }

  async getMetrics(phone) {
    return this.conversationManager.getMetrics(phone);
  }

  async close() {
    await this.conversationManager.close();
  }
}

module.exports = QualificationEngine;
