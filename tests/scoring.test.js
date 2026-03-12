const { getPrompt } = require("../src/prompts");
const { scoreLead, evaluateCondition, getPriority, getSLA } = require("../src/scoring/engine");

describe("scoring engine", () => {
  test("scores hot when hot condition is matched", () => {
    const result = scoreLead(
      { timeline: "urgente", service_interest: "implante" },
      {
        hot: {
          matchType: "any",
          conditions: [
            {
              field: "timeline",
              operator: "contains",
              values: ["urgente", "esta semana"],
            },
            {
              field: "service_interest",
              operator: "contains",
              values: ["implante"],
            },
          ],
        },
        warm: {
          matchType: "any",
          conditions: [
            { field: "timeline", operator: "contains", values: ["pronto"] },
          ],
        },
        cold: { conditions: [] },
      },
    );

    expect(result.score).toBe("hot");
    expect(result.action).toBe("book_appointment");
  });

  test("scores warm when hot conditions are not matched", () => {
    const result = scoreLead(
      { timeline: "pronto" },
      {
        hot: {
          matchType: "all",
          conditions: [
            { field: "timeline", operator: "contains", values: ["urgente"] },
          ],
        },
        warm: {
          matchType: "any",
          conditions: [
            {
              field: "timeline",
              operator: "contains",
              values: ["pronto", "este mes"],
            },
          ],
        },
        cold: { conditions: [] },
      },
    );

    expect(result.score).toBe("warm");
    expect(result.action).toBe("nurture_sequence");
  });

  test("defaults to cold when no rules match", () => {
    const result = scoreLead(
      {},
      {
        hot: { conditions: [] },
        warm: { conditions: [] },
        cold: {
          conditions: [
            { field: "timeline", operator: "contains", values: ["no"] },
          ],
        },
      },
    );

    expect(result.score).toBe("cold");
  });

  test("greater_than returns false for NaN values", () => {
    const consoleSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const result = evaluateCondition(
      { score: "not-a-number" },
      { field: "score", operator: "greater_than", value: 50 },
    );
    consoleSpy.mockRestore();
    expect(result).toBe(false);
  });

  test("less_than returns false for NaN values", () => {
    const consoleSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const result = evaluateCondition(
      { score: "abc" },
      { field: "score", operator: "less_than", value: 50 },
    );
    consoleSpy.mockRestore();
    expect(result).toBe(false);
  });

  test("contains handles null condition.values gracefully", () => {
    const result = evaluateCondition(
      { timeline: "now" },
      { field: "timeline", operator: "contains", values: null },
    );
    expect(result).toBe(false);
  });

  test("equals handles undefined condition.values gracefully", () => {
    const result = evaluateCondition(
      { timeline: "now" },
      { field: "timeline", operator: "equals" },
    );
    expect(result).toBe(false);
  });

  test("not_contains handles null condition.values gracefully", () => {
    const result = evaluateCondition(
      { timeline: "now" },
      { field: "timeline", operator: "not_contains", values: null },
    );
    // If no values to check against, nothing matches, so not_contains is true
    expect(result).toBe(true);
  });

  describe("active wedge scoring logic", () => {
    test("dental prompt logic keeps urgent implant leads HOT", () => {
      const result = scoreLead(
        {
          timeline: "urgente esta semana",
          service_interest: "implante dental",
        },
        getPrompt("dental").scoringLogic,
      );

      expect(result.score).toBe("hot");
    });

    test("med_spa prompt logic treats event-driven repeat-treatment leads as HOT", () => {
      const result = scoreLead(
        {
          timeline: "tengo un evento este mes",
          treatment_history: "sí, ya me lo hice",
          treatment_interest: "botox",
        },
        getPrompt("med_spa").scoringLogic,
      );

      expect(result.score).toBe("hot");
    });

    test("real_estate prompt logic keeps preapproved buyers HOT", () => {
      const result = scoreLead(
        {
          financing_status: "crédito preaprobado",
          timeline: "necesito cerrar este mes",
        },
        getPrompt("real_estate").scoringLogic,
      );

      expect(result.score).toBe("hot");
    });
  });

  test("maps priority and SLA", () => {
    expect(getPriority("hot")).toBe(1);
    expect(getPriority("warm")).toBe(2);
    expect(getPriority("cold")).toBe(3);
    expect(getSLA("hot").responseTime).toBe("5 minutes");
  });
});
