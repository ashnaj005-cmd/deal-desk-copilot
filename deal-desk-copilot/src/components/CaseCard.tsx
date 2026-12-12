import { formatMonths, formatPct, formatUsd } from "@/lib/format";
import { SCENARIO_ORDER, type BusinessCaseResult, type SensitivityReport } from "@/lib/roi";
import { Badge, Card } from "./ui";

export function CaseCard({
  result,
  sens,
  confirmed,
  total,
  blockers,
}: {
  result: BusinessCaseResult | null;
  sens: SensitivityReport | null;
  confirmed: number;
  total: number;
  blockers: number;
}) {
  if (!result || !sens) {
    const pct = total ? Math.round((confirmed / total) * 100) : 0;
    return (
      <Card id="case" title="Business case" aside="3-year horizon">
        <div className="rounded-xl border border-dashed border-line-strong p-6 text-center">
          <p className="text-sm font-medium text-ink">Waiting on your confirmation</p>
          <p className="mt-1 text-sm text-muted">
            {blockers} {blockers === 1 ? "item blocks" : "items block"} the case. The numbers appear here the moment
            every row is confirmed.
          </p>
          <div className="mx-auto mt-4 h-1.5 max-w-48 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="tabular mt-2 text-xs text-muted">
            {confirmed} of {total} confirmed
          </p>
        </div>
      </Card>
    );
  }

  const c = result.scenarios.conservative;
  return (
    <Card id="case" title="Business case" aside={`${result.horizonYears}-year horizon`}>
      <div className="rounded-xl bg-accent-soft p-5">
        <p className="text-[11px] font-medium uppercase tracking-wider text-accent">Conservative payback</p>
        <p className="tabular mt-1 text-4xl font-semibold tracking-tight text-[#1e1b4b]">{formatMonths(c.paybackMonths)}</p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Tile label={`${result.horizonYears}-yr ROI`} value={formatPct(c.roi)} />
        <Tile label={`${result.horizonYears}-yr net value`} value={formatUsd(c.netValue)} />
      </div>

      <div className="mt-4">
        {sens.flagged ? (
          <Badge tone="warn">⚠ Payback can reach {formatMonths(sens.worstPaybackMonths)} at ±25%</Badge>
        ) : (
          <Badge tone="good">✓ Holds at ±25% on every input</Badge>
        )}
      </div>

      <table className="mt-5 w-full text-sm">
        <thead>
          <tr className="text-[11px] uppercase tracking-wider text-muted">
            <th className="pb-2 text-left font-medium">Scenario</th>
            <th className="pb-2 text-right font-medium">Benefit / yr</th>
            <th className="pb-2 text-right font-medium">Payback</th>
            <th className="pb-2 text-right font-medium">ROI</th>
          </tr>
        </thead>
        <tbody className="tabular">
          {SCENARIO_ORDER.map((name) => {
            const s = result.scenarios[name];
            return (
              <tr key={name} className="border-t border-line">
                <td className="py-2 capitalize text-ink-2">{name}</td>
                <td className="py-2 text-right">{formatUsd(s.annualBenefit.total)}</td>
                <td className="py-2 text-right">{formatMonths(s.paybackMonths)}</td>
                <td className="py-2 text-right">{formatPct(s.roi)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-4 text-sm leading-6 text-muted">
        Cost of doing nothing: <span className="tabular font-medium text-ink">{formatUsd(result.costOfInactionMonthly)}</span>{" "}
        a month.
      </p>
    </Card>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-canvas p-4">
      <p className="text-[11px] font-medium uppercase tracking-wider text-muted">{label}</p>
      <p className="tabular mt-1 text-2xl font-semibold tracking-tight">{value}</p>
    </div>
  );
}
