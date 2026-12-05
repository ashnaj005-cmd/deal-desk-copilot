import { formatMonths, formatPct, formatUsd } from "../format";
import { isUsdUnit } from "../extraction/catalog";
import type { Assumption, Driver } from "../roi/assumptions";
import { DEFAULT_SCENARIOS, DEFAULTS, SCENARIO_ORDER } from "../roi/scenarios";
import type { SensitivityReport } from "../roi/sensitivity";
import type { BusinessCaseResult, ScenarioName } from "../roi/types";

/**
 * The results table: every number the narrative is allowed to use.
 * The UI shows it, the AI writes from it, and the number check tests against it.
 */
export interface TableRow {
  section: "Inputs" | "Scenario settings" | "Results" | "Risk check";
  label: string;
  /** Exactly as shown to the seller and the AI. */
  display: string;
}

const plain = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

export function displayAssumption(a: Assumption): string {
  if (a.value === null) return "Missing";
  if (isUsdUnit(a.unit)) return formatUsd(a.value);
  if (a.unit === "share") return formatPct(a.value);
  return `${plain(a.value)} ${a.unit}`;
}

const SCENARIO_LABEL: Record<ScenarioName, string> = {
  conservative: "Conservative",
  expected: "Expected",
  aggressive: "Aggressive",
};

export function buildResultsTable(
  assumptions: Assumption[],
  drivers: Driver[],
  result: BusinessCaseResult,
  sens: SensitivityReport,
): TableRow[] {
  const rows: TableRow[] = [];
  const push = (section: TableRow["section"], label: string, display: string) =>
    rows.push({ section, label, display });

  for (const a of assumptions) push("Inputs", a.label, displayAssumption(a));
  push("Inputs", "Horizon", `${result.horizonYears} years`);

  for (const name of SCENARIO_ORDER) {
    const s = DEFAULT_SCENARIOS[name];
    const L = SCENARIO_LABEL[name];
    if (drivers.includes("time")) push("Scenario settings", `${L}: share of saved time put to productive use`, formatPct(s.realization));
    push("Scenario settings", `${L}: adoption`, formatPct(s.adoption));
    if (s.costUplift) push("Scenario settings", `${L}: cost risk added`, formatPct(s.costUplift));
    if (drivers.includes("revenue")) push("Scenario settings", `${L}: revenue counted`, s.includeRevenue ? "Yes" : "No");
  }

  if (drivers.includes("time")) push("Results", "Gross annual value of time saved (before haircuts)", formatUsd(result.grossTimeValue));
  for (const name of SCENARIO_ORDER) {
    const s = result.scenarios[name];
    const L = SCENARIO_LABEL[name];
    if (drivers.includes("time")) push("Results", `${L}: annual time-saved benefit`, formatUsd(s.annualBenefit.time));
    if (drivers.includes("costAvoided")) push("Results", `${L}: annual cost avoided`, formatUsd(s.annualBenefit.costAvoided));
    if (drivers.includes("revenue")) push("Results", `${L}: annual revenue gained`, formatUsd(s.annualBenefit.revenue));
    push("Results", `${L}: total annual benefit`, formatUsd(s.annualBenefit.total));
    push("Results", `${L}: annual subscription`, formatUsd(s.annualSubscription));
    push("Results", `${L}: year-1 cost`, formatUsd(s.year1Cost));
    push("Results", `${L}: ${result.horizonYears}-year cost`, formatUsd(s.totalCost));
    push("Results", `${L}: ${result.horizonYears}-year benefit`, formatUsd(s.totalBenefit));
    push("Results", `${L}: ${result.horizonYears}-year net value`, formatUsd(s.netValue));
    push("Results", `${L}: ${result.horizonYears}-year ROI`, formatPct(s.roi));
    push("Results", `${L}: payback`, formatMonths(s.paybackMonths));
  }
  push("Results", "Cost of doing nothing (expected case, per month)", formatUsd(result.costOfInactionMonthly));

  push("Risk check", "Swing applied to each input", formatPct(DEFAULTS.sensitivitySwing));
  push("Risk check", "Payback limit the buyer's CFO is likely to apply", `${DEFAULTS.paybackFlagMonths} months`);
  push("Risk check", "Worst conservative payback after the swing", formatMonths(sens.worstPaybackMonths));
  push("Risk check", "Flagged", sens.flagged ? "Yes: payback can pass the limit" : "No: payback holds");
  return rows;
}

/** The table as plain text for the AI prompt. */
export function tableAsText(rows: TableRow[]): string {
  let section = "";
  const lines: string[] = [];
  for (const r of rows) {
    if (r.section !== section) {
      section = r.section;
      lines.push(`\n## ${section}`);
    }
    lines.push(`- ${r.label}: ${r.display}`);
  }
  return lines.join("\n").trim();
}
