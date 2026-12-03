"use client";

import { DEFAULTS, findProblems, type Driver } from "@/lib/roi";
import type { ReviewRow } from "@/lib/extract/verify";
import { NumberInput } from "./NumberInput";

const SOURCE_STYLES: Record<string, string> = {
  quote: "bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100",
  seller: "bg-sky-50 text-sky-900 dark:bg-sky-950 dark:text-sky-100",
  benchmark: "bg-violet-50 text-violet-900 dark:bg-violet-950 dark:text-violet-100",
  default: "bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100",
};
const SOURCE_LABELS: Record<string, string> = {
  quote: "From the call",
  seller: "Seller",
  benchmark: "Benchmark",
  default: "Default",
};

/**
 * The seller's checkpoint. Nothing reaches the engine until every row is filled
 * and confirmed, i.e. findProblems() returns nothing.
 */
export function AssumptionsTable({
  rows,
  drivers,
  warnings,
  onChange,
  onBack,
  onBuild,
}: {
  rows: ReviewRow[];
  drivers: Driver[];
  warnings: string[];
  onChange: (rows: ReviewRow[]) => void;
  onBack: () => void;
  onBuild: () => void;
}) {
  const problems = findProblems(rows, drivers);
  const update = (i: number, patch: Partial<ReviewRow>) =>
    onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const remaining = rows.filter((r) => !r.confirmed).length;

  return (
    <div className="space-y-6">
      {warnings.length > 0 && (
        <div className="rounded-md bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <p className="font-medium">Your offer doesn&apos;t match the notes</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-neutral-50 text-neutral-500 dark:bg-neutral-900">
            <tr>
              <th className="px-3 py-2 font-medium">Input</th>
              <th className="w-36 px-3 py-2 font-medium">Value</th>
              <th className="px-3 py-2 font-medium">Where it came from</th>
              <th className="w-24 px-3 py-2 text-center font-medium">Confirm</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr
                key={r.key}
                className={`border-t border-neutral-200 align-top dark:border-neutral-800 ${r.value === null ? "bg-amber-50/60 dark:bg-amber-950/30" : ""}`}
              >
                <td className="px-3 py-3">
                  <div className="font-medium">{r.label}</div>
                  <div className="text-xs text-neutral-500">{r.unit}</div>
                </td>
                <td className="px-3 py-3">
                  <NumberInput
                    aria-label={r.label}
                    value={r.value}
                    // Editing a value makes it the seller's number and asks for a fresh confirmation.
                    onChange={(v) => update(i, { value: v, source: "seller", confirmed: false })}
                  />
                </td>
                <td className="px-3 py-3">
                  <span className={`inline-block rounded px-1.5 py-0.5 text-xs font-medium ${SOURCE_STYLES[r.source]}`}>
                    {SOURCE_LABELS[r.source]}
                  </span>
                  {r.quote && (
                    <blockquote className="mt-1 border-l-2 border-neutral-300 pl-2 text-neutral-700 italic dark:border-neutral-600 dark:text-neutral-300">
                      “{r.quote}”
                    </blockquote>
                  )}
                  {r.formula && r.source === "quote" && (
                    <p className="mt-1 font-mono text-xs text-neutral-500">= {r.formula} (checked in code)</p>
                  )}
                  {r.flag && r.value === null && <p className="mt-1 text-amber-800 dark:text-amber-200">{r.flag}</p>}
                  {r.rejectedQuote && r.value === null && (
                    <p className="mt-1 text-xs text-neutral-500">The AI pointed to: “{r.rejectedQuote}”</p>
                  )}
                  {r.optional && (
                    <button
                      type="button"
                      onClick={() => onChange(rows.filter((_, j) => j !== i))}
                      className="mt-1 block text-xs text-neutral-500 underline underline-offset-2"
                    >
                      Remove this cost line
                    </button>
                  )}
                </td>
                <td className="px-3 py-3 text-center">
                  <input
                    type="checkbox"
                    aria-label={`Confirm ${r.label}`}
                    checked={r.confirmed}
                    disabled={r.value === null}
                    onChange={(e) => update(i, { confirmed: e.target.checked })}
                    className="h-4 w-4 disabled:cursor-not-allowed"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {drivers.includes("time") && (
        <p className="text-sm text-neutral-500">
          Time saved also uses {DEFAULTS.workingWeeksPerYear} working weeks a year, a {DEFAULTS.loadFactor}× load
          factor for benefits and overhead, and {DEFAULTS.hoursPerYear.toLocaleString("en-US")} paid hours a year.
        </p>
      )}

      {problems.length > 0 ? (
        <div className="rounded-md bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100" role="status">
          <p className="font-medium">
            Blocked: {problems.length} {problems.length === 1 ? "item needs" : "items need"} attention before the
            engine can run
          </p>
          <ul className="mt-2 list-disc pl-5">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-emerald-800 dark:text-emerald-200" role="status">
          All {rows.length} assumptions are confirmed.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-md border border-neutral-300 px-4 py-2 dark:border-neutral-700"
        >
          Back
        </button>
        <button
          type="button"
          disabled={problems.length > 0}
          onClick={onBuild}
          className="rounded-md bg-neutral-900 px-4 py-2 font-medium text-white disabled:cursor-not-allowed disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900"
        >
          Build business case
        </button>
        {remaining > 0 && <span className="text-sm text-neutral-500">{remaining} left to confirm</span>}
      </div>
    </div>
  );
}
