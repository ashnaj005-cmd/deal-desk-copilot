/**
 * Builds the exportable CFO one-pager as Markdown. Pure: every number comes
 * from the engine result or the confirmed table, formatted the same way the
 * UI shows it.
 */
import { formatAssumption } from "./ai/facts";
import { formatMonths, formatPct, formatUsd } from "./format";
import type { Assumption } from "./roi/assumptions";
import { DEFAULT_SCENARIOS, SCENARIO_ORDER } from "./roi/scenarios";
import type { SensitivityReport } from "./roi/sensitivity";
import type { BusinessCaseResult } from "./roi/types";

export interface ExportObjection {
  objection: string;
  response: string;
}

export interface ExportInput {
  dealName: string;
  date: string; // ISO date, passed in so the output is deterministic
  assumptions: Assumption[];
  result: BusinessCaseResult;
  sens: SensitivityReport;
  narrative?: string;
  objections?: ExportObjection[];
}

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function sourceText(a: Assumption): string {
  if (a.source === "quote" && a.quote) return `Buyer: "${a.quote}"`;
  if (a.source === "benchmark" && a.citation) return `Benchmark: ${a.citation}`;
  if (a.source === "default") return "Default";
  return "Seller-confirmed";
}

export function buildMarkdown(x: ExportInput): string {
  const years = x.result.horizonYears;
  const out: string[] = [`# Business case: ${x.dealName}`, "", `_Prepared ${x.date}_`, ""];

  if (x.narrative) out.push(x.narrative.trim(), "");

  out.push(
    "## Scenarios",
    "",
    `| Scenario | Realization / adoption | Annual benefit | Payback | ${years}-yr net value | ${years}-yr ROI |`,
    "| --- | --- | ---: | ---: | ---: | ---: |",
  );
  for (const name of SCENARIO_ORDER) {
    const s = x.result.scenarios[name];
    const sc = DEFAULT_SCENARIOS[name];
    out.push(
      `| ${cap(name)}${name === "conservative" ? " (headline)" : ""} | ${formatPct(sc.realization)} / ${formatPct(sc.adoption)} | ${formatUsd(s.annualBenefit.total)} | ${formatMonths(s.paybackMonths)} | ${formatUsd(s.netValue)} | ${formatPct(s.roi)} |`,
    );
  }
  out.push(
    "",
    `Cost of doing nothing: ${formatUsd(x.result.costOfInactionMonthly)} per month (expected case).`,
    "",
    "## Assumptions",
    "",
    "| Input | Value | Source |",
    "| --- | ---: | --- |",
    ...x.assumptions.map((a) => `| ${cell(a.label)} | ${cell(formatAssumption(a))} | ${cell(sourceText(a))} |`),
    "",
    "## Stress test",
    "",
    x.sens.flagged
      ? `Flagged: moving one input ±25% can push conservative payback to ${formatMonths(x.sens.worstPaybackMonths)}.`
      : `Holds: moving any one input ±25% keeps conservative payback at or under ${formatMonths(x.sens.worstPaybackMonths)}.`,
    "",
  );

  if (x.objections?.length) {
    out.push("## Likely CFO questions", "");
    for (const o of x.objections) out.push(`**${o.objection}**`, "", o.response, "");
  }

  out.push(
    "---",
    "",
    "_Method: time saved = users × hours saved × working weeks × loaded hourly cost × realization × adoption. Hard costs avoided are not haircut. Revenue is excluded from the conservative case. Conservative costs carry a +15% risk adjustment._",
    "",
  );
  return out.join("\n");
}

/** File name like "business-case-brieflane-x-harborline-data.md". */
export function exportFileName(dealName: string, ext: string): string {
  const slug = dealName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "deal";
  return `business-case-${slug}.${ext}`;
}
