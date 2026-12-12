import { formatAssumption } from "@/lib/ai/facts";
import { sourceText } from "@/lib/export";
import { formatMonths, formatPct, formatUsd } from "@/lib/format";
import { DEFAULT_SCENARIOS, SCENARIO_ORDER, type Assumption, type BusinessCaseResult, type SensitivityReport } from "@/lib/roi";
import { Markdown } from "./Markdown";

/**
 * The print-only CFO brief (about two pages). Hidden on screen; "Save as PDF" prints it.
 * Same data and formatting as the Markdown export.
 */
export function OnePager({
  dealName,
  date,
  assumptions,
  result,
  sens,
  narrative,
  objections,
}: {
  dealName: string;
  date: string;
  assumptions: Assumption[];
  result: BusinessCaseResult;
  sens: SensitivityReport;
  narrative: string;
  objections: { objection: string; response: string }[];
}) {
  const c = result.scenarios.conservative;
  const y = result.horizonYears;
  return (
    <article className="hidden text-[11px] leading-[1.5] text-ink print:block">
      <header className="flex items-end justify-between border-b border-line pb-3">
        <div>
          <p className="text-[9px] font-semibold uppercase tracking-widest text-accent">Business case</p>
          <h1 className="text-[20px] font-semibold tracking-tight">{dealName}</h1>
        </div>
        <p className="text-muted">{date}</p>
      </header>

      <div className="mt-4 grid grid-cols-4 gap-2">
        {[
          ["Conservative payback", formatMonths(c.paybackMonths)],
          [`${y}-yr ROI`, formatPct(c.roi)],
          [`${y}-yr net value`, formatUsd(c.netValue)],
          ["Cost of waiting / mo", formatUsd(result.costOfInactionMonthly)],
        ].map(([k, v], i) => (
          <div key={k} className={`rounded-lg p-2.5 ${i === 0 ? "bg-accent-soft" : "border border-line"}`}>
            <p className="text-[8px] font-medium uppercase tracking-wider text-muted">{k}</p>
            <p className="tabular text-[15px] font-semibold">{v}</p>
          </div>
        ))}
      </div>

      <section className="mt-4 break-inside-avoid">
        <Markdown text={narrative} />
      </section>

      <section className="mt-4 break-inside-avoid">
        <H>Scenarios</H>
        <table className="tabular w-full">
          <thead className="text-muted">
            <tr>
              <Th>Scenario</Th>
              <Th>Realization / adoption</Th>
              <Th right>Benefit / yr</Th>
              <Th right>Payback</Th>
              <Th right>{y}-yr net</Th>
              <Th right>ROI</Th>
            </tr>
          </thead>
          <tbody>
            {SCENARIO_ORDER.map((n) => {
              const s = result.scenarios[n];
              return (
                <tr key={n} className="border-t border-line">
                  <Td>{n[0].toUpperCase() + n.slice(1)}</Td>
                  <Td>
                    {formatPct(DEFAULT_SCENARIOS[n].realization)} / {formatPct(DEFAULT_SCENARIOS[n].adoption)}
                  </Td>
                  <Td right>{formatUsd(s.annualBenefit.total)}</Td>
                  <Td right>{formatMonths(s.paybackMonths)}</Td>
                  <Td right>{formatUsd(s.netValue)}</Td>
                  <Td right>{formatPct(s.roi)}</Td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-1.5 text-muted">
          Stress test:{" "}
          {sens.flagged
            ? `flagged. Moving one input ±25% can push conservative payback to ${formatMonths(sens.worstPaybackMonths)}.`
            : `holds. Moving any one input ±25% keeps conservative payback at or under ${formatMonths(sens.worstPaybackMonths)}.`}
        </p>
      </section>

      <section className="mt-4 break-inside-avoid">
        <H>Assumptions</H>
        <table className="w-full">
          <tbody>
            {assumptions.map((a) => (
              <tr key={a.key} className="border-t border-line align-top">
                <Td>{a.label}</Td>
                <Td right>
                  <span className="tabular whitespace-nowrap">{formatAssumption(a)}</span>
                </Td>
                <td className="py-1 pl-3 text-ink-2">{sourceText(a)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {objections.length > 0 && (
        <section className="mt-4">
          <H>Likely CFO questions</H>
          {objections.map((o) => (
            <div key={o.objection} className="mt-1.5 break-inside-avoid">
              <p className="font-semibold">{o.objection}</p>
              <p className="text-ink-2">{o.response}</p>
            </div>
          ))}
        </section>
      )}

      <p className="mt-4 border-t border-line pt-2 text-[9px] text-muted">
        Method: time saved = users × hours saved × working weeks × loaded hourly cost × realization × adoption. Hard
        costs avoided are not haircut. Revenue is excluded from the conservative case. Conservative costs carry a +15%
        risk adjustment.
      </p>
    </article>
  );
}

const H = ({ children }: { children: React.ReactNode }) => (
  <h2 className="mb-1 text-[9px] font-semibold uppercase tracking-widest text-muted">{children}</h2>
);
const Th = ({ children, right }: { children: React.ReactNode; right?: boolean }) => (
  <th className={`pb-1 font-medium ${right ? "text-right" : "text-left"}`}>{children}</th>
);
const Td = ({ children, right }: { children: React.ReactNode; right?: boolean }) => (
  <td className={`py-1 ${right ? "text-right" : ""}`}>{children}</td>
);
