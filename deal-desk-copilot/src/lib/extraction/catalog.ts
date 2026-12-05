import type { AssumptionKey, Driver } from "../roi/assumptions";

/**
 * What each assumption row means, in the units the engine expects.
 * The AI reports numbers as the buyer said them; code converts them to these units.
 */
export type TargetPeriod = "week" | "year" | "none";

export interface KeySpec {
  key: AssumptionKey;
  label: string;
  unit: string;
  /** The period the engine wants. "none" = a count or a one-time amount. */
  period: TargetPeriod;
  /** True when the engine wants a share (0..1), e.g. a win rate. */
  share?: boolean;
  driver: Driver | "offer";
  /** What the AI should look for, in plain words. */
  hint: string;
}

export const KEY_SPECS: KeySpec[] = [
  { key: "time.users", label: "People doing the work", unit: "people", period: "none", driver: "time", hint: "How many people do the work the product would speed up." },
  { key: "time.hoursSavedPerWeek", label: "Hours saved per person", unit: "hours/week", period: "week", driver: "time", hint: "Hours the BUYER expects the product to save per person (not hours spent today)." },
  { key: "time.annualSalary", label: "Salary per person", unit: "USD/year", period: "year", driver: "time", hint: "Typical annual salary or pay of those people." },
  { key: "time.workingWeeksPerYear", label: "Working weeks per year", unit: "weeks", period: "none", driver: "time", hint: "Only if the buyer states it." },
  { key: "time.loadFactor", label: "Load factor (benefits + overhead)", unit: "x salary", period: "none", driver: "time", hint: "Only if the buyer states it." },
  { key: "time.hoursPerYear", label: "Paid hours per year", unit: "hours", period: "none", driver: "time", hint: "Only if the buyer states it." },
  { key: "costAvoided.toolsReplaced", label: "Tools replaced", unit: "USD/year", period: "year", driver: "costAvoided", hint: "Spend on existing tools the buyer says they would cancel." },
  { key: "costAvoided.hiresAvoided", label: "Hires avoided", unit: "USD/year", period: "year", driver: "costAvoided", hint: "Cost of planned hires the buyer says they would not make." },
  { key: "costAvoided.contractorSpendCut", label: "Contractor or agency spend cut", unit: "USD/year", period: "year", driver: "costAvoided", hint: "Contractor, agency, or outsourcing spend the buyer agrees would stop." },
  { key: "revenue.extraOpportunitiesPerYear", label: "Extra deals per year", unit: "deals/year", period: "year", driver: "revenue", hint: "A specific count of extra deals or opportunities." },
  { key: "revenue.winRate", label: "Win rate", unit: "share", period: "none", share: true, driver: "revenue", hint: "The win rate the buyer states." },
  { key: "revenue.averageContractValue", label: "Average contract value", unit: "USD", period: "none", driver: "revenue", hint: "The buyer's average deal or contract value." },
  { key: "offer.pricePerSeatAnnual", label: "Price per seat", unit: "USD/seat/year", period: "year", driver: "offer", hint: "The seller's per-seat price." },
  { key: "offer.seats", label: "Seats", unit: "seats", period: "none", driver: "offer", hint: "Number of seats quoted." },
  { key: "offer.flatAnnualFee", label: "Flat annual fee", unit: "USD/year", period: "year", driver: "offer", hint: "A flat (not per-seat) subscription price." },
  { key: "offer.implementationCost", label: "Implementation / setup fee", unit: "USD one-time", period: "none", driver: "offer", hint: "One-time setup, onboarding, or implementation fee." },
];

export const SPEC_BY_KEY = new Map(KEY_SPECS.map((s) => [s.key, s]));
export const ALL_KEYS = KEY_SPECS.map((s) => s.key) as [AssumptionKey, ...AssumptionKey[]];

/** Engine defaults the seller sees as rows (they can confirm or override them). */
export const DEFAULT_ROW_KEYS: AssumptionKey[] = [
  "time.workingWeeksPerYear",
  "time.loadFactor",
  "time.hoursPerYear",
];

/** Rows each driver needs before the case can run. */
export const DRIVER_ROWS: Record<Driver, AssumptionKey[]> = {
  time: ["time.users", "time.hoursSavedPerWeek", "time.annualSalary"],
  costAvoided: [], // at least one cost line, chosen from what was said
  revenue: ["revenue.extraOpportunitiesPerYear", "revenue.winRate", "revenue.averageContractValue"],
};

/** Working days in a week, used to turn "per day" into "per week". */
export const WORKDAYS_PER_WEEK = 5;

export const isUsdUnit = (unit: string) => unit.startsWith("USD");
