import type { AssumptionKey, Driver } from "../roi/assumptions";

export interface KeyMeta {
  label: string;
  unit: string;
  /** What the model should look for. Goes into the extraction prompt. */
  hint: string;
}

export const KEY_META: Record<AssumptionKey, KeyMeta> = {
  "time.users": {
    label: "People affected",
    unit: "people",
    hint: "Number of people whose time the product saves.",
  },
  "time.hoursSavedPerWeek": {
    label: "Hours saved per person per week",
    unit: "hours/week",
    hint: "Hours each person gets back per week with the product (not hours spent today).",
  },
  "time.workingWeeksPerYear": { label: "Working weeks per year", unit: "weeks", hint: "Working weeks per year." },
  "time.annualSalary": {
    label: "Annual salary per person",
    unit: "USD/year",
    hint: "Typical annual salary or base pay for one of those people.",
  },
  "time.loadFactor": { label: "Load factor", unit: "multiplier", hint: "Benefits and overhead multiplier." },
  "time.hoursPerYear": { label: "Paid hours per year", unit: "hours", hint: "Paid hours per year." },
  "costAvoided.toolsReplaced": {
    label: "Tools replaced",
    unit: "USD/year",
    hint: "Annual spend on tools the buyer says they would cancel.",
  },
  "costAvoided.hiresAvoided": {
    label: "Hires avoided",
    unit: "USD/year",
    hint: "Annual cost of planned hires the buyer says they would not need.",
  },
  "costAvoided.contractorSpendCut": {
    label: "Contractor or agency spend cut",
    unit: "USD/year",
    hint: "Annual contractor or agency spend the buyer says they would cut.",
  },
  "revenue.extraOpportunitiesPerYear": {
    label: "Extra deals per year",
    unit: "deals/year",
    hint: "Extra opportunities or saved deals per year, only if a specific number is stated.",
  },
  "revenue.winRate": {
    label: "Win rate",
    unit: "share (0-1)",
    hint: "Win rate as a share between 0 and 1 (40% = 0.4).",
  },
  "revenue.averageContractValue": {
    label: "Average contract value",
    unit: "USD",
    hint: "Average deal or contract value.",
  },
  "offer.pricePerSeatAnnual": { label: "Price per seat", unit: "USD/seat/year", hint: "Seller's price per seat per year." },
  "offer.seats": { label: "Seats", unit: "seats", hint: "Number of seats quoted." },
  "offer.flatAnnualFee": { label: "Flat annual fee", unit: "USD/year", hint: "Seller's flat annual price." },
  "offer.implementationCost": {
    label: "Implementation cost",
    unit: "USD one-time",
    hint: "One-time setup, onboarding, or implementation fee.",
  },
};

export const DRIVER_LABELS: Record<Driver, string> = {
  time: "Time saved",
  costAvoided: "Cost avoided",
  revenue: "Revenue gained",
};

export const ALL_DRIVERS: Driver[] = ["time", "costAvoided", "revenue"];

/** Keys the AI extracts for each driver. Defaults (weeks, load factor) are not extracted. */
export const DRIVER_KEYS: Record<Driver, AssumptionKey[]> = {
  time: ["time.users", "time.hoursSavedPerWeek", "time.annualSalary"],
  costAvoided: ["costAvoided.toolsReplaced", "costAvoided.hiresAvoided", "costAvoided.contractorSpendCut"],
  revenue: ["revenue.extraOpportunitiesPerYear", "revenue.winRate", "revenue.averageContractValue"],
};

/** Cost lines are individually optional: any one is enough for the driver. */
export const OPTIONAL_KEYS = new Set<AssumptionKey>(DRIVER_KEYS.costAvoided);

export const OFFER_KEYS: AssumptionKey[] = [
  "offer.pricePerSeatAnnual",
  "offer.seats",
  "offer.flatAnnualFee",
  "offer.implementationCost",
];

/** Keys requested from the model: the chosen drivers' inputs plus the offer (for cross-checking). */
export function keysFor(drivers: Driver[]): AssumptionKey[] {
  const ordered = ALL_DRIVERS.filter((d) => drivers.includes(d));
  return [...ordered.flatMap((d) => DRIVER_KEYS[d]), ...OFFER_KEYS];
}
