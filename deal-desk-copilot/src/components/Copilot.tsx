"use client";

import { useMemo, useState } from "react";
import type { ExtractedAssumption, ExtractionResult } from "@/lib/ai/extraction";
import type { Fact } from "@/lib/ai/facts";
import { formatMonths, formatPct, formatUsd } from "@/lib/format";
import {
  buildBusinessCase,
  findProblems,
  SCENARIO_ORDER,
  sensitivity,
  toDealInputs,
  type Driver,
} from "@/lib/roi";
import { Markdown } from "./Markdown";

interface Sample {
  id: string;
  title: string;
  text: string;
}

interface NarrativeResponse {
  narrative: string;
  check: { ok: boolean; unsupported: string[] };
  attempts: number;
  facts: Fact[];
}

const DRIVER_LABELS: Record<Driver, string> = {
  time: "Time saved",
  costAvoided: "Cost avoided",
  revenue: "Revenue gained",
};

/** Rows that belong to an active driver, plus the offer. */
const inScope = (a: ExtractedAssumption, drivers: Driver[]) => {
  const group = a.key.split(".")[0];
  return group === "offer" || drivers.includes(group as Driver);
};

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const extra = Array.isArray(data.problems) ? ` ${data.problems.join(" ")}` : "";
    throw new Error((data.error ?? `Request failed (${res.status}).`) + extra);
  }
  return data as T;
}

export function Copilot({ samples }: { samples: Sample[] }) {
  const [notes, setNotes] = useState("");
  const [dealName, setDealName] = useState("");
  const [extraction, setExtraction] = useState<ExtractionResult | null>(null);
  const [rows, setRows] = useState<ExtractedAssumption[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [busy, setBusy] = useState<"extract" | "narrative" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [narrative, setNarrative] = useState<NarrativeResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const table = useMemo(() => rows.filter((r) => inScope(r, drivers)), [rows, drivers]);
  const problems = useMemo(() => (drivers.length ? findProblems(table, drivers) : ["Pick at least one value driver."]), [table, drivers]);

  const caseResult = useMemo(() => {
    if (problems.length) return null;
    try {
      const inputs = toDealInputs(table, drivers);
      return { result: buildBusinessCase(inputs), sens: sensitivity(inputs) };
    } catch (err) {
      return { error: err instanceof Error ? err.message : "Invalid inputs." };
    }
  }, [problems, table, drivers]);

  function loadSample(s: Sample) {
    setNotes(s.text);
    setDealName(s.title);
    reset();
  }

  function reset() {
    setExtraction(null);
    setRows([]);
    setDrivers([]);
    setNarrative(null);
    setError(null);
  }

  async function extract() {
    reset();
    setBusy("extract");
    try {
      const data = await post<ExtractionResult>("/api/extract", { notes });
      setExtraction(data);
      setRows(data.assumptions);
      setDrivers(data.drivers);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Extraction failed.");
    } finally {
      setBusy(null);
    }
  }

  function updateRow(key: string, patch: Partial<ExtractedAssumption>) {
    setNarrative(null);
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function editValue(r: ExtractedAssumption, raw: string) {
    const parsed = raw.trim() === "" ? null : Number(raw);
    if (parsed !== null && !Number.isFinite(parsed)) return;
    const value = parsed !== null && r.unit === "share" ? parsed / 100 : parsed;
    // A seller edit replaces the quote as the source, and needs confirming again.
    updateRow(r.key, { value, source: "seller", quote: undefined, conversion: undefined, confirmed: false });
  }

  function toggleDriver(d: Driver) {
    setNarrative(null);
    setDrivers((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  }

  async function writeNarrative() {
    setBusy("narrative");
    setError(null);
    try {
      const assumptions = table.map(({ key, label, value, unit, source, quote, citation, confirmed }) => ({
        key, label, value, unit, source, quote, citation, confirmed,
      }));
      setNarrative(await post<NarrativeResponse>("/api/narrative", { dealName: dealName || "Untitled deal", drivers, assumptions }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Narrative failed.");
    } finally {
      setBusy(null);
    }
  }

  async function copyNarrative() {
    if (!narrative) return;
    await navigator.clipboard.writeText(narrative.narrative);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const confirmable = table.filter((r) => r.value !== null && !r.confirmed);
  /** Active drivers with no values at all: usually a driver the seller should untick. */
  const emptyDrivers = drivers.filter((d) => !table.some((r) => r.key.startsWith(`${d}.`) && r.value !== null));

  return (
    <div className="mt-10 space-y-10">
      {/* Step 1 */}
      <section>
        <StepHeading n={1} title="Paste your discovery notes" />
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <span className="py-1 text-neutral-500">Try a mock call:</span>
          {samples.map((s) => (
            <button
              key={s.id}
              onClick={() => loadSample(s)}
              className="rounded-full border border-neutral-300 px-3 py-1 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-900"
            >
              {s.title}
            </button>
          ))}
        </div>
        <input
          value={dealName}
          onChange={(e) => setDealName(e.target.value)}
          placeholder="Deal name (e.g. Acme x Globex)"
          className="mt-4 w-full rounded-md border border-neutral-300 bg-transparent px-3 py-2 text-sm dark:border-neutral-700"
        />
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={12}
          placeholder="Paste call notes or a transcript…"
          className="mt-3 w-full rounded-md border border-neutral-300 bg-transparent px-3 py-2 font-mono text-sm dark:border-neutral-700"
        />
        <div className="mt-3 flex items-center gap-3">
          <button
            onClick={extract}
            disabled={busy !== null || notes.trim().length < 40}
            className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 dark:bg-white dark:text-neutral-900"
          >
            {busy === "extract" ? "Reading the notes…" : "Extract assumptions"}
          </button>
          {busy === "extract" && <span className="text-sm text-neutral-500">Usually 10–20 seconds.</span>}
        </div>
      </section>

      {error && (
        <p role="alert" className="rounded-md bg-red-50 p-4 text-sm text-red-900 dark:bg-red-950 dark:text-red-100">
          {error}
        </p>
      )}

      {/* Step 2 */}
      {extraction && (
        <section>
          <StepHeading n={2} title="Confirm every assumption" />
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            Nothing reaches the ROI engine until you confirm it. Edit any value; your edit replaces the quote as its source.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
            <span className="text-neutral-500">Value drivers:</span>
            {(Object.keys(DRIVER_LABELS) as Driver[]).map((d) => (
              <label key={d} className="flex items-center gap-2">
                <input type="checkbox" checked={drivers.includes(d)} onChange={() => toggleDriver(d)} />
                {DRIVER_LABELS[d]}
              </label>
            ))}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-neutral-500">
                <tr>
                  <th className="py-2 pr-3 font-medium">Assumption</th>
                  <th className="py-2 pr-3 font-medium">Value</th>
                  <th className="py-2 pr-3 font-medium">Source</th>
                  <th className="py-2 font-medium">Confirmed</th>
                </tr>
              </thead>
              <tbody>
                {table.map((r) => (
                  <tr key={r.key} className="border-t border-neutral-200 align-top dark:border-neutral-800">
                    <td className="py-3 pr-3">
                      <div className="font-medium">{r.label}</div>
                      <div className="text-xs text-neutral-500">{r.key}</div>
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          step="any"
                          aria-label={`${r.label} value`}
                          value={r.value === null ? "" : r.unit === "share" ? +(r.value * 100).toFixed(4) : r.value}
                          onChange={(e) => editValue(r, e.target.value)}
                          className={`w-32 rounded border bg-transparent px-2 py-1 ${
                            r.value === null ? "border-amber-400" : "border-neutral-300 dark:border-neutral-700"
                          }`}
                        />
                        <span className="whitespace-nowrap text-xs text-neutral-500">{r.unit === "share" ? "%" : r.unit}</span>
                      </div>
                      {r.conversion && <div className="mt-1 text-xs text-neutral-500">Code converted: {r.conversion}</div>}
                    </td>
                    <td className="max-w-sm py-3 pr-3">
                      {r.quote ? (
                        <q className="italic text-neutral-700 dark:text-neutral-300">{r.quote}</q>
                      ) : r.value !== null ? (
                        <span className="text-neutral-500">Entered by seller</span>
                      ) : null}
                      {r.value === null && r.flag && (
                        <div className="text-amber-700 dark:text-amber-300">{r.flag}</div>
                      )}
                    </td>
                    <td className="py-3">
                      <input
                        type="checkbox"
                        aria-label={`Confirm ${r.label}`}
                        checked={r.confirmed}
                        disabled={r.value === null}
                        onChange={(e) => updateRow(r.key, { confirmed: e.target.checked })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {confirmable.length > 0 && (
            <button
              onClick={() => {
                setNarrative(null);
                setRows((prev) => prev.map((r) => (inScope(r, drivers) && r.value !== null ? { ...r, confirmed: true } : r)));
              }}
              className="mt-3 text-sm underline underline-offset-4"
            >
              I&apos;ve checked them: confirm all {confirmable.length} rows with values
            </button>
          )}

          {extraction.vagueClaims.length > 0 && (
            <div className="mt-6 rounded-md border border-neutral-200 p-4 text-sm dark:border-neutral-800">
              <p className="font-medium">Not used as numbers</p>
              <ul className="mt-2 space-y-2">
                {extraction.vagueClaims.map((c) => (
                  <li key={c.quote}>
                    <q className="italic">{c.quote}</q>
                    <span className="text-neutral-500"> — {c.why}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {problems.length > 0 && (
            <div className="mt-6 rounded-md bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
              {emptyDrivers.length > 0 && (
                <p className="mb-3">
                  The notes have no numbers for {emptyDrivers.map((d) => DRIVER_LABELS[d]).join(" or ")}. Untick it to
                  build the case without it, or go get the numbers from the buyer.
                </p>
              )}
              <p className="font-medium">The case is blocked until these are fixed:</p>
              <ul className="mt-2 list-disc pl-5">
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Step 3 */}
      {caseResult && "result" in caseResult && caseResult.result && (
        <section>
          <StepHeading n={3} title="Business case" />
          <table className="mt-4 w-full text-left text-sm">
            <thead className="text-neutral-500">
              <tr>
                <th className="py-1 font-medium">Scenario</th>
                <th className="py-1 font-medium">Annual benefit</th>
                <th className="py-1 font-medium">Payback</th>
                <th className="py-1 font-medium">3-yr net value</th>
                <th className="py-1 font-medium">3-yr ROI</th>
              </tr>
            </thead>
            <tbody>
              {SCENARIO_ORDER.map((name) => {
                const s = caseResult.result.scenarios[name];
                return (
                  <tr key={name} className="border-t border-neutral-200 dark:border-neutral-800">
                    <td className="py-2 capitalize">{name}{name === "conservative" && <span className="ml-2 text-xs text-neutral-500">headline</span>}</td>
                    <td className="py-2">{formatUsd(s.annualBenefit.total)}</td>
                    <td className="py-2">{formatMonths(s.paybackMonths)}</td>
                    <td className="py-2">{formatUsd(s.netValue)}</td>
                    <td className="py-2">{formatPct(s.roi)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">
            Cost of doing nothing: {formatUsd(caseResult.result.costOfInactionMonthly)} a month.{" "}
            {caseResult.sens.flagged
              ? `Flag: at ±25% on one input, conservative payback can reach ${formatMonths(caseResult.sens.worstPaybackMonths)}.`
              : `Holds up: worst conservative payback at ±25% is ${formatMonths(caseResult.sens.worstPaybackMonths)}.`}
          </p>

          <div className="mt-6">
            <StepHeading n={4} title="CFO narrative" />
            <button
              onClick={writeNarrative}
              disabled={busy !== null}
              className="mt-3 rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 dark:bg-white dark:text-neutral-900"
            >
              {busy === "narrative" ? "Writing…" : narrative ? "Rewrite narrative" : "Write CFO narrative"}
            </button>

            {narrative && (
              <div className="mt-4 rounded-lg border border-neutral-200 p-5 dark:border-neutral-800">
                {narrative.check.ok ? (
                  <p className="mb-4 text-sm text-emerald-700 dark:text-emerald-400">
                    ✓ Every number below was checked against the business case table.
                  </p>
                ) : (
                  <p className="mb-4 rounded bg-red-50 p-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-100">
                    Do not send: these numbers are not in the table ({narrative.check.unsupported.join(", ")}). Rewrite or edit before sharing.
                  </p>
                )}
                <Markdown text={narrative.narrative} />
                <button onClick={copyNarrative} className="mt-4 text-sm underline underline-offset-4">
                  {copied ? "Copied" : "Copy as Markdown"}
                </button>
              </div>
            )}
          </div>
        </section>
      )}
      {caseResult && "error" in caseResult && (
        <p className="rounded-md bg-red-50 p-4 text-sm text-red-900 dark:bg-red-950 dark:text-red-100">{caseResult.error}</p>
      )}
    </div>
  );
}

function StepHeading({ n, title }: { n: number; title: string }) {
  return (
    <h2 className="flex items-center gap-3 text-lg font-semibold">
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-neutral-900 text-sm text-white dark:bg-white dark:text-neutral-900">
        {n}
      </span>
      {title}
    </h2>
  );
}
