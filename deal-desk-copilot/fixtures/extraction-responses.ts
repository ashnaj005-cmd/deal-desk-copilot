/**
 * Canned model outputs for the mocked extraction tests.
 *
 * These are realistic outputs, not copies of the answer keys. Some rows need a
 * formula, and some are traps the verifier has to catch:
 * - a quote that isn't in the notes word for word
 * - a vague phrase turned into a number
 * - a formula that doesn't equal its value
 * - a formula built on numbers the quote doesn't state
 *
 * They test the pipeline and guardrails, not the model. `npm run eval:live`
 * scores the real model.
 */
import type { ExtractedRow, ExtractionOutput } from "../src/lib/extract/schema";

const row = (
  key: ExtractedRow["key"],
  value: number | null,
  unit: string,
  quote: string | null = null,
  formula: string | null = null,
): ExtractedRow => ({ key, value, unit, quote, formula });

export const CANNED_RESPONSES: Record<string, ExtractionOutput> = {
  "sdr-research": {
    rows: [
      row("time.users", 12, "people", "We have 12 SDRs on the team right now."),
      // Per day -> per week: the AI writes the formula, code checks it.
      row("time.hoursSavedPerWeek", 7.5, "hours/week", "it would save us an hour and a half a day per rep", "1.5 * 5"),
      row("time.annualSalary", 75_000, "USD/year", "Base is around $75,000."),
      row("offer.pricePerSeatAnnual", 1200, "USD/seat/year", "pricing is $1,200 per seat per year"),
      row("offer.seats", 12, "seats", "For 12 seats"),
      row("offer.flatAnnualFee", null, "USD/year"),
      row("offer.implementationCost", 5000, "USD one-time", "a one-time $5,000 onboarding fee"),
    ],
  },
  "finance-close": {
    rows: [
      row("time.users", 6, "people", "The team is 6 accountants"),
      row("time.hoursSavedPerWeek", 6, "hours/week", "Realistically about 6 hours a week per accountant."),
      row("time.annualSalary", 90_000, "USD/year", "They average about $90,000."),
      row("costAvoided.toolsReplaced", 18_000, "USD/year", "We pay $18,000 a year for a reconciliation add-on"),
      row("costAvoided.hiresAvoided", null, "USD/year"),
      // A different, valid quote from the answer key's: "half" is an exact number word.
      row(
        "costAvoided.contractorSpendCut",
        12_000,
        "USD/year",
        "That runs us $24,000 a year. If close got shorter, I think we could cut that in half.",
        "24000 * 0.5",
      ),
      row("offer.pricePerSeatAnnual", null, "USD/seat/year"),
      row("offer.seats", null, "seats"),
      row("offer.flatAnnualFee", 36_000, "USD/year", "we do a flat $36,000 a year"),
      row("offer.implementationCost", 8000, "USD one-time", "plus $8,000 for implementation"),
    ],
  },
  "support-tickets": {
    rows: [
      row("time.users", 20, "people", "We have 20 support agents"),
      row("time.hoursSavedPerWeek", 5, "hours/week", "I'd take the full 5 hours a week per agent."),
      row("time.annualSalary", 52_000, "USD/year", "About $52,000."),
      row("costAvoided.toolsReplaced", null, "USD/year"),
      row(
        "costAvoided.hiresAvoided",
        110_000,
        "USD/year",
        "We have approval to hire 2 more agents next year at about $55,000 each, loaded.",
        "2 * 55000",
      ),
      row("costAvoided.contractorSpendCut", null, "USD/year"),
      row("offer.pricePerSeatAnnual", 900, "USD/seat/year", "Our pricing is $900 per agent seat per year"),
      row("offer.seats", 20, "seats", "so 20 seats"),
      row("offer.flatAnnualFee", null, "USD/year"),
      row("offer.implementationCost", 10_000, "USD one-time", "plus a $10,000 setup fee"),
    ],
  },
  recruiting: {
    rows: [
      row("time.users", 4, "people", "We have 4 recruiters"),
      row("time.hoursSavedPerWeek", 6, "hours/week", "I'd estimate 6 hours a week per recruiter."),
      row("time.annualSalary", 80_000, "USD/year", "About $80,000."),
      row("costAvoided.contractorSpendCut", 24_000, "USD/year", "So around $24,000 a year in agency fees."),
      row("offer.pricePerSeatAnnual", 3000, "USD/seat/year", "Pricing is $3,000 per recruiter seat per year"),
      row("offer.seats", 4, "seats", "so 4 seats"),
      row("offer.implementationCost", 2500, "USD one-time", "a $2,500 onboarding fee"),
    ],
  },
  "messy-call": {
    rows: [
      // Trap: paraphrased quote that isn't in the notes.
      row("time.users", 15, "people", "the team is about 15 reps"),
      // Trap: vague phrase turned into a number.
      row("time.hoursSavedPerWeek", 3, "hours/week", "A few hours a week, maybe."),
      row("time.annualSalary", null, "USD/year"),
      // Trap: "double" is not a number, and 10 isn't in the quote.
      row("revenue.extraOpportunitiesPerYear", 20, "deals/year", "Honestly, I think this could double our pipeline.", "2 * 10"),
      // Trap: the formula doesn't equal the value and has no grounding.
      row("revenue.winRate", 0.25, "share", "I'd have to check with ops.", "1 / 3"),
      row("revenue.averageContractValue", 40_000, "USD", "Our average contract value is about $40,000."),
      row("offer.pricePerSeatAnnual", null, "USD/seat/year"),
      row("offer.seats", null, "seats"),
      row("offer.flatAnnualFee", 15_000, "USD/year", "Our pricing is $15,000 a year flat"),
      row("offer.implementationCost", 3000, "USD one-time", "plus a $3,000 setup"),
    ],
  },
};
