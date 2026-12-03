"use client";

import { useMemo } from "react";
import { formatMonths, formatPct, formatUsd } from "@/lib/format";
import { KEY_META } from "@/lib/extract/keys";
import type { ReviewRow } from "@/lib/extract/verify";
import type { RenderedNarrative } from "@/lib/narrative/check";
import {
  buildBusinessCase,
  DEFAULTS,
  SCENARIO_ORDER,
  sensitivity,
  toDealInputs,
  type AssumptionKey,
  type Driver,
} from "@/lib/roi";
import { NarrativePanel } from "./NarrativePanel";

export function ResultsView({
  rows,
  drivers,
  narrative,
  onNarrative,
  onBack,
}: {
  rows: ReviewRow[];
  drivers: Driver[];
  narrative: RenderedNarrative | null;
  onNarrative: (n: RenderedNarrative | null) => void;
  onBack: () => void;
}) {
  const computed = useMemo(() => {
    try {
      const inputs = toDealInputs(rows, drivers);
      return { result: buildBusinessCase(inputs), sens: sensitivity(inputs) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [rows, drivers]);

  const back = (
    <button type="button" onClick={onBack} className="rounded-md border border-neutral-300 px-4 py-2 dark:border-neutral-700">
      Back to assumptions
    </button>
  );

  if ("error" in computed) {
    return (
      <div className="space-y-4">
        <p role="alert" className="rounded-md bg-red-50 p-4 text-sm text-red-900 dark:bg-red-950 dark:text-red-100">
          The engine rejected these inputs: {computed.error}
        </p>
        {back}
      </div>
    );
  }

  const { result, sens } = computed;
  const c = result.scenarios.conservative;
  const swing = Math.round(DEFAULTS.sensitivitySwing * 100);

  return (
    <div className="space-y-8">
      <section className="grid gap-4 sm:grid-cols-3">
        <Stat label="Conservative payback" value={formatMonths(c.paybackMonths)} />
        <Stat label={`Conservative ${result.horizonYears}-yr ROI`} value={formatPct(c.roi)} />
        <Stat label="Cost of doing nothing" value={`${formatUsd(result.costOfInactionMonthly)}/mo`} />
      </section>

      <section>
        <h2 className="text-lg font-semibold">Scenarios</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-neutral-500">
              <tr>
                <th className="py-1 font-medium">Scenario</th>
                <th className="py-1 font-medium">Annual benefit</th>
                <th className="py-1 font-medium">Year-1 cost</th>
                <th className="py-1 font-medium">Payback</th>
                <th className="py-1 font-medium">{result.horizonYears}-yr net value</th>
                <th className="py-1 font-medium">{result.horizonYears}-yr ROI</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {SCENARIO_ORDER.map((name) => {
                const s = result.scenarios[name];
                return (
                  <tr key={name} className="border-t border-neutral-200 dark:border-neutral-800">
                    <td className="py-2 capitalize">{name}</td>
                    <td className="py-2">{formatUsd(s.annualBenefit.total)}</td>
                    <td className="py-2">{formatUsd(s.year1Cost)}</td>
                    <td className="py-2">{formatMonths(s.paybackMonths)}</td>
                    <td className="py-2">{formatUsd(s.netValue)}</td>
                    <td className="py-2">{formatPct(s.roi)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-neutral-500">
          Conservative counts 50% of time saved at 55% adoption, adds 15% to costs, and leaves out revenue.
        </p>
      </section>

      <section>
        <h2 className="text-lg font-semibold">Sensitivity check</h2>
        <p
          className={`mt-2 rounded-md p-3 text-sm ${
            sens.flagged
              ? "bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100"
              : "bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100"
          }`}
        >
          {sens.flagged
            ? `Flag: moving a single input by ±${swing}% can push conservative payback to ${formatMonths(sens.worstPaybackMonths)}, past the ${DEFAULTS.paybackFlagMonths}-month bar. Expect the CFO to push on it.`
            : `Holds up: with any single input moved ±${swing}%, conservative payback stays at or under ${formatMonths(sens.worstPaybackMonths)}.`}
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className="text-neutral-500">
              <tr>
                <th className="py-1 font-medium">Input</th>
                <th className="py-1 font-medium">−{swing}%</th>
                <th className="py-1 font-medium">As confirmed</th>
                <th className="py-1 font-medium">+{swing}%</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {sens.rows
                // Unused cost lines are 0, so moving them changes nothing.
                .filter((r) => r.low !== r.base || r.high !== r.base)
                .map((r) => (
                <tr key={r.input} className="border-t border-neutral-200 dark:border-neutral-800">
                  <td className="py-2">{KEY_META[r.input as AssumptionKey]?.label ?? r.input}</td>
                  <td className="py-2">{formatMonths(r.low)}</td>
                  <td className="py-2">{formatMonths(r.base)}</td>
                  <td className="py-2">{formatMonths(r.high)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-neutral-500">Conservative payback with one input moved at a time.</p>
      </section>

      <section>
        <h2 className="text-lg font-semibold">Assumptions behind these numbers</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {rows.map((r) => (
            <li key={r.key}>
              <span className="font-medium">{r.label}:</span> {r.value?.toLocaleString("en-US")} {r.unit}{" "}
              <span className="text-neutral-500">
                {r.source === "quote" ? `— “${r.quote}”` : "— entered by the seller"}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <NarrativePanel rows={rows} drivers={drivers} narrative={narrative} onNarrative={onNarrative} />

      {back}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
      <div className="text-sm text-neutral-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}
