import { formatMonths, formatPct, formatUsd } from "../format";
import { KEY_META } from "../extract/keys";
import type { ReviewRow } from "../extract/verify";
import { DEFAULTS, SCENARIO_ORDER, type BusinessCaseResult, type SensitivityReport } from "../roi";

/** A number the narrative may use: its formatted value and what it means. */
export interface Token {
  value: string;
  meaning: string;
  /** The buyer's words, when the number came from the call. */
  quote?: string;
}

export type TokenMap = Record<string, Token>;

const formatInput = (r: ReviewRow): string => {
  if (r.unit.startsWith("USD")) return formatUsd(r.value!);
  if (r.key === "revenue.winRate") return formatPct(r.value!);
  return r.value!.toLocaleString("en-US");
};

/**
 * Every number the narrative is allowed to contain, computed by the engine or
 * confirmed by the seller. The AI writes {{name}}; code fills in the value.
 */
export function buildTokens(result: BusinessCaseResult, sens: SensitivityReport, rows: ReviewRow[]): TokenMap {
  const t: TokenMap = {};
  const years = result.horizonYears;

  for (const name of SCENARIO_ORDER) {
    const s = result.scenarios[name];
    t[`${name}.payback`] = { value: formatMonths(s.paybackMonths), meaning: `${name} case: payback period` };
    t[`${name}.roi`] = { value: formatPct(s.roi), meaning: `${name} case: ${years}-year ROI` };
    t[`${name}.annualBenefit`] = { value: formatUsd(s.annualBenefit.total), meaning: `${name} case: total annual benefit` };
    t[`${name}.netValue`] = { value: formatUsd(s.netValue), meaning: `${name} case: ${years}-year net value after costs` };
    t[`${name}.year1Cost`] = { value: formatUsd(s.year1Cost), meaning: `${name} case: year-1 cost (subscription + implementation)` };
    if (s.annualBenefit.time > 0) {
      t[`${name}.timeBenefit`] = { value: formatUsd(s.annualBenefit.time), meaning: `${name} case: annual value of time saved` };
    }
    if (s.annualBenefit.costAvoided > 0) {
      t[`${name}.costAvoided`] = { value: formatUsd(s.annualBenefit.costAvoided), meaning: `${name} case: annual hard costs avoided` };
    }
    if (s.annualBenefit.revenue > 0) {
      t[`${name}.revenue`] = { value: formatUsd(s.annualBenefit.revenue), meaning: `${name} case: annual revenue gained` };
    }
  }

  t.costOfInaction = { value: formatUsd(result.costOfInactionMonthly), meaning: "cost of doing nothing, per month (expected case)" };
  t.horizonYears = { value: String(years), meaning: "number of years modeled" };
  t.paybackBar = { value: `${DEFAULTS.paybackFlagMonths} months`, meaning: "payback threshold CFOs commonly apply" };
  t["sensitivity.swing"] = { value: formatPct(DEFAULTS.sensitivitySwing), meaning: "how far each input was moved in the stress test" };
  t["sensitivity.worstPayback"] = {
    value: formatMonths(sens.worstPaybackMonths),
    meaning: `worst conservative payback when any one input moves by the swing (${sens.flagged ? "past" : "within"} the payback bar)`,
  };

  for (const r of rows) {
    if (r.value === null) continue;
    t[`input.${r.key}`] = {
      value: formatInput(r),
      meaning: `${KEY_META[r.key]?.label ?? r.label} (${r.unit})${r.source === "quote" ? ", from the call" : ", entered by the seller"}`,
      ...(r.source === "quote" && r.quote ? { quote: r.quote } : {}),
    };
  }
  return t;
}
