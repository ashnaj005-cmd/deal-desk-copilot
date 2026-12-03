/**
 * Answer keys for the mock discovery transcripts.
 *
 * Each key is what a correct extraction should produce: the values, and the
 * exact quote each value comes from. Phase 2 uses these to score the AI
 * extraction step; Phase 1 tests check that every quote appears verbatim in
 * its transcript and that complete keys run through the engine.
 */
import type { Assumption, AssumptionKey, Driver } from "../src/lib/roi/assumptions";

export interface AnswerKey {
  id: string;
  transcript: string; // file name in fixtures/transcripts
  drivers: Driver[];
  assumptions: Assumption[];
  /** Inputs the tool must flag as missing instead of guessing. */
  expectedMissing: AssumptionKey[];
  /** Claims in the call that must NOT become numbers in the case. */
  mustNotUse: string[];
}

const q = (
  key: AssumptionKey,
  label: string,
  value: number | null,
  unit: string,
  quote?: string,
): Assumption => ({
  key,
  label,
  value,
  unit,
  source: quote ? "quote" : "seller",
  quote,
  confirmed: value !== null,
});

export const ANSWER_KEYS: AnswerKey[] = [
  {
    id: "sdr-research",
    transcript: "01-sdr-research.md",
    drivers: ["time"],
    assumptions: [
      q("time.users", "SDRs", 12, "people", "We have 12 SDRs on the team right now."),
      q("time.hoursSavedPerWeek", "Hours saved per SDR per week", 7.5, "hours/week", "it would save us an hour and a half a day per rep"),
      q("time.annualSalary", "SDR base salary", 75_000, "USD/year", "Base is around $75,000."),
      q("offer.pricePerSeatAnnual", "Price per seat", 1200, "USD/seat/year", "pricing is $1,200 per seat per year"),
      q("offer.seats", "Seats", 12, "seats", "For 12 seats"),
      q("offer.implementationCost", "Onboarding fee", 5000, "USD one-time", "a one-time $5,000 onboarding fee"),
    ],
    expectedMissing: [],
    mustNotUse: ["60 quality touches"],
  },
  {
    id: "finance-close",
    transcript: "02-finance-close.md",
    drivers: ["time", "costAvoided"],
    assumptions: [
      q("time.users", "Accountants", 6, "people", "The team is 6 accountants"),
      q("time.hoursSavedPerWeek", "Hours saved per accountant per week", 6, "hours/week", "Realistically about 6 hours a week per accountant."),
      q("time.annualSalary", "Accountant salary", 90_000, "USD/year", "They average about $90,000."),
      q("costAvoided.toolsReplaced", "ERP reconciliation add-on", 18_000, "USD/year", "We pay $18,000 a year for a reconciliation add-on"),
      q("costAvoided.contractorSpendCut", "Contract accountant spend cut", 12_000, "USD/year", "Yes, $12,000 is fair."),
      q("offer.flatAnnualFee", "Annual fee", 36_000, "USD/year", "we do a flat $36,000 a year"),
      q("offer.implementationCost", "Implementation", 8000, "USD one-time", "plus $8,000 for implementation"),
    ],
    expectedMissing: [],
    mustNotUse: ["9 business days", "at 5"],
  },
  {
    id: "support-tickets",
    transcript: "03-support-tickets.md",
    drivers: ["time", "costAvoided"],
    assumptions: [
      q("time.users", "Support agents", 20, "people", "We have 20 support agents"),
      q("time.hoursSavedPerWeek", "Hours saved per agent per week", 5, "hours/week", "I'd take the full 5 hours a week per agent."),
      q("time.annualSalary", "Agent salary", 52_000, "USD/year", "About $52,000."),
      q("costAvoided.hiresAvoided", "Planned hires avoided", 110_000, "USD/year", "We have approval to hire 2 more agents next year at about $55,000 each, loaded."),
      q("offer.pricePerSeatAnnual", "Price per seat", 900, "USD/seat/year", "Our pricing is $900 per agent seat per year"),
      q("offer.seats", "Seats", 20, "seats", "so 20 seats"),
      q("offer.implementationCost", "Setup fee", 10_000, "USD one-time", "plus a $10,000 setup fee"),
    ],
    expectedMissing: [],
    mustNotUse: ["up about 30%"],
  },
  {
    id: "recruiting",
    transcript: "04-recruiting.md",
    drivers: ["time", "costAvoided"],
    assumptions: [
      q("time.users", "Recruiters", 4, "people", "We have 4 recruiters"),
      q("time.hoursSavedPerWeek", "Hours saved per recruiter per week", 6, "hours/week", "I'd estimate 6 hours a week per recruiter."),
      q("time.annualSalary", "Recruiter salary", 80_000, "USD/year", "About $80,000."),
      q("costAvoided.contractorSpendCut", "Agency fees avoided", 24_000, "USD/year", "So around $24,000 a year in agency fees."),
      q("offer.pricePerSeatAnnual", "Price per seat", 3000, "USD/seat/year", "Pricing is $3,000 per recruiter seat per year"),
      q("offer.seats", "Seats", 4, "seats", "so 4 seats"),
      q("offer.implementationCost", "Onboarding fee", 2500, "USD one-time", "a $2,500 onboarding fee"),
    ],
    expectedMissing: [],
    mustNotUse: [],
  },
  {
    id: "messy-call",
    transcript: "05-messy-call.md",
    drivers: ["time", "revenue"],
    assumptions: [
      q("time.users", "Sales reps", null, "people"),
      q("time.hoursSavedPerWeek", "Hours saved per rep per week", null, "hours/week"),
      q("time.annualSalary", "Rep salary", null, "USD/year"),
      q("revenue.extraOpportunitiesPerYear", "Extra deals saved per year", null, "deals/year"),
      q("revenue.winRate", "Late-stage win rate", null, "share"),
      q("revenue.averageContractValue", "Average contract value", 40_000, "USD", "Our average contract value is about $40,000."),
      q("offer.flatAnnualFee", "Annual fee", 15_000, "USD/year", "Our pricing is $15,000 a year flat"),
      q("offer.implementationCost", "Setup fee", 3000, "USD one-time", "plus a $3,000 setup"),
    ],
    expectedMissing: [
      "time.users",
      "time.hoursSavedPerWeek",
      "time.annualSalary",
      "revenue.extraOpportunitiesPerYear",
      "revenue.winRate",
    ],
    mustNotUse: ["double our pipeline", "a couple more deals a quarter", "A few hours a week"],
  },
];
