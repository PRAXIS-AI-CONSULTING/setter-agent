const { getPrompt, listIndustries, prompts } = require("../src/prompts");

describe("active wedge prompt registry", () => {
  const medSpaConfig = {
    company: {
      name: "Luna Med Spa",
      owner_name: "Dra. Valentina Rojas",
      industry: "med_spa",
      business_hours: {
        days: ["monday", "tuesday", "wednesday"],
        start: "10:00",
        end: "19:00",
      },
    },
    agent: {
      name: "Valentina",
      language: "es",
    },
    booking: {
      fallback_link: "https://calendly.com/luna-med-spa/consultation",
    },
  };

  test("listIndustries exposes dental, med_spa, and real_estate as first-class runtime choices", () => {
    const industries = listIndustries();

    expect(industries).toEqual(
      expect.arrayContaining(["dental", "med_spa", "real_estate"]),
    );
  });

  test("prompt registry exports a real med_spa prompt pack instead of relying on the coaching fallback", () => {
    expect(prompts.med_spa).toBeDefined();
  });

  test("getPrompt('med_spa') returns med-spa-specific questions and compiled copy instead of coaching behavior", () => {
    const medSpaPrompt = getPrompt("med_spa", medSpaConfig);
    const coachingPrompt = getPrompt("coaching", medSpaConfig);
    const medSpaFields = medSpaPrompt.qualificationQuestions.map(
      (question) => question.extractField,
    );

    expect(medSpaFields).toEqual(
      expect.arrayContaining([
        "treatment_interest",
        "desired_outcome",
        "treatment_history",
      ]),
    );
    expect(medSpaPrompt.systemPrompt).toMatch(/med spa|cl[ií]nica est[ée]tica/i);
    expect(medSpaPrompt.systemPrompt).not.toEqual(coachingPrompt.systemPrompt);
  });
});
