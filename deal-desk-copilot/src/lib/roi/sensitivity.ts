import { runScenario } from "./engine";
import { DEFAULT_SCENARIOS, DEFAULTS } from "./scenarios";
import type { DealInputs, Scenario } from "./types";

export interface SensitivityRow {
  input: string;
  low: number | null; // payback months with input -swing
  base: number | null;
  high: number | null; // payback months with input +swing
}

export interface SensitivityReport {
  rows: SensitivityRow[];
  /** Worst-case payback across all swings (null = never pays back). */
  worstPaybackMonths: number | null;
  /** True when any swing pushes payback past the flag threshold. */
  flagged: boolean;
}

type Path = [keyof DealInputs, string];

/** Inputs worth stress-testing, if present on the deal. */
const CANDIDATES: Path[] = [
  ["time", "users"],
  ["time", "hoursSavedPerWeek"],
  ["time", "annualSalary"],
  ["costAvoided", "toolsReplaced"],
  ["costAvoided", "hiresAvoided"],
  ["costAvoided", "contractorSpendCut"],
  ["revenue", "extraOpportunitiesPerYear"],
  ["offer", "pricePerSeatAnnual"],
  ["offer", "seats"],
  ["offer", "flatAnnualFee"],
];

function withScaled(inputs: DealInputs, [group, key]: Path, factor: number): DealInputs {
  const section = inputs[group] as Record<string, number> | undefined;
  return { ...inputs, [group]: { ...section, [key]: (section?.[key] ?? 0) * factor } };
}

/**
 * Moves each input by +/-swing and reports conservative-case payback.
 * Costs get worse when price goes UP, so the "low" column for price is the
 * favorable side; worst case is taken across both directions.
 */
export function sensitivity(
  inputs: DealInputs,
  scenario: Scenario = DEFAULT_SCENARIOS.conservative,
  swing: number = DEFAULTS.sensitivitySwing,
  flagMonths: number = DEFAULTS.paybackFlagMonths,
): SensitivityReport {
  const base = runScenario(inputs, scenario).paybackMonths;
  const rows: SensitivityRow[] = [];

  for (const path of CANDIDATES) {
    const section = inputs[path[0]] as Record<string, unknown> | undefined;
    if (!section || typeof section[path[1]] !== "number") continue;
    rows.push({
      input: `${path[0]}.${path[1]}`,
      low: runScenario(withScaled(inputs, path, 1 - swing), scenario).paybackMonths,
      base,
      high: runScenario(withScaled(inputs, path, 1 + swing), scenario).paybackMonths,
    });
  }

  const all = [base, ...rows.flatMap((r) => [r.low, r.high])];
  const worst = all.includes(null) ? null : Math.max(...(all as number[]));
  return { rows, worstPaybackMonths: worst, flagged: worst === null || worst > flagMonths };
}
