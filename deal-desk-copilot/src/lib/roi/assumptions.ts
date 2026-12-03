import { DEFAULTS } from "./scenarios";
import type { DealInputs } from "./types";

/**
 * The assumptions table is the only bridge between the AI and the engine.
 * The AI proposes rows (each with a source quote); the seller confirms them;
 * only then can they become engine inputs.
 */
export type SourceTag = "quote" | "seller" | "benchmark" | "default";

export type AssumptionKey =
  | "time.users"
  | "time.hoursSavedPerWeek"
  | "time.workingWeeksPerYear"
  | "time.annualSalary"
  | "time.loadFactor"
  | "time.hoursPerYear"
  | "costAvoided.toolsReplaced"
  | "costAvoided.hiresAvoided"
  | "costAvoided.contractorSpendCut"
  | "revenue.extraOpportunitiesPerYear"
  | "revenue.winRate"
  | "revenue.averageContractValue"
  | "offer.pricePerSeatAnnual"
  | "offer.seats"
  | "offer.flatAnnualFee"
  | "offer.implementationCost";

export interface Assumption {
  key: AssumptionKey;
  label: string;
  value: number | null; // null = missing
  unit: string;
  source: SourceTag;
  /** Exact words from the notes. Required when source is "quote". */
  quote?: string;
  /** Benchmark citation. Required when source is "benchmark". */
  citation?: string;
  confirmed: boolean;
}

export type Driver = "time" | "costAvoided" | "revenue";

const REQUIRED: Record<Driver, AssumptionKey[]> = {
  time: ["time.users", "time.hoursSavedPerWeek", "time.annualSalary"],
  costAvoided: [], // any one cost line is enough
  revenue: [
    "revenue.extraOpportunitiesPerYear",
    "revenue.winRate",
    "revenue.averageContractValue",
  ],
};

export class AssumptionError extends Error {
  constructor(public readonly problems: string[]) {
    super(problems.join(" "));
    this.name = "AssumptionError";
  }
}

/** Rows that block the case, in plain language for the UI. */
export function findProblems(table: Assumption[], drivers: Driver[]): string[] {
  const problems: string[] = [];
  const byKey = new Map(table.map((a) => [a.key, a]));

  for (const a of table) {
    if (a.value === null) problems.push(`${a.label} is missing.`);
    else if (!a.confirmed) problems.push(`${a.label} has not been confirmed.`);
    if (a.source === "quote" && !a.quote?.trim()) {
      problems.push(`${a.label} is tagged as a quote but has no quote.`);
    }
    if (a.source === "benchmark" && !a.citation?.trim()) {
      problems.push(`${a.label} is a benchmark with no citation.`);
    }
  }
  for (const d of drivers) {
    for (const k of REQUIRED[d]) {
      if (!byKey.has(k)) problems.push(`${k} is required for the ${d} driver.`);
    }
  }
  if (drivers.includes("costAvoided") && !table.some((a) => a.key.startsWith("costAvoided."))) {
    problems.push("Cost avoided needs at least one cost line.");
  }
  const hasFlat = byKey.has("offer.flatAnnualFee");
  const hasSeats = byKey.has("offer.pricePerSeatAnnual") && byKey.has("offer.seats");
  if (!hasFlat && !hasSeats) problems.push("The offer needs a flat fee or a seat price and seat count.");
  if (!byKey.has("offer.implementationCost")) problems.push("Implementation cost is required (use 0 if none).");
  return problems;
}

/** Converts a fully confirmed table into engine inputs, or throws. */
export function toDealInputs(table: Assumption[], drivers: Driver[]): DealInputs {
  const problems = findProblems(table, drivers);
  if (problems.length) throw new AssumptionError(problems);

  const v = (k: AssumptionKey, fallback?: number): number | undefined => {
    const row = table.find((a) => a.key === k);
    return row?.value ?? fallback;
  };

  const inputs: DealInputs = {
    offer: {
      pricePerSeatAnnual: v("offer.pricePerSeatAnnual"),
      seats: v("offer.seats"),
      flatAnnualFee: v("offer.flatAnnualFee"),
      implementationCost: v("offer.implementationCost") ?? 0,
    },
  };
  if (drivers.includes("time")) {
    inputs.time = {
      users: v("time.users")!,
      hoursSavedPerWeek: v("time.hoursSavedPerWeek")!,
      annualSalary: v("time.annualSalary")!,
      workingWeeksPerYear: v("time.workingWeeksPerYear", DEFAULTS.workingWeeksPerYear)!,
      loadFactor: v("time.loadFactor", DEFAULTS.loadFactor)!,
      hoursPerYear: v("time.hoursPerYear", DEFAULTS.hoursPerYear)!,
    };
  }
  if (drivers.includes("costAvoided")) {
    inputs.costAvoided = {
      toolsReplaced: v("costAvoided.toolsReplaced", 0)!,
      hiresAvoided: v("costAvoided.hiresAvoided", 0)!,
      contractorSpendCut: v("costAvoided.contractorSpendCut", 0)!,
    };
  }
  if (drivers.includes("revenue")) {
    inputs.revenue = {
      extraOpportunitiesPerYear: v("revenue.extraOpportunitiesPerYear")!,
      winRate: v("revenue.winRate")!,
      averageContractValue: v("revenue.averageContractValue")!,
    };
  }
  return inputs;
}
