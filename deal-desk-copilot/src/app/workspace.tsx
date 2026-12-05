"use client";

import { useMemo, useState } from "react";
import { KEY_SPECS, SPEC_BY_KEY } from "@/lib/extraction/catalog";
import { defaultRow, emptyRow, rowsForDriver, type DraftAssumption, type DraftTable } from "@/lib/extraction/parse";
import { runCase } from "@/lib/narrative/case";
import type { NumberCheck } from "@/lib/narrative/check";
import type { TableRow } from "@/lib/narrative/results-table";
import type { Narrative } from "@/lib/narrative/schema";
import { findProblems, type AssumptionKey, type Driver } from "@/lib/roi";

export interface Sample {
  id: string;
  notes: string;
}

interface NarrativeResponse {
  narrative: Narrative;
  check: NumberCheck;
  attempts: number;
  table: TableRow[];
}

const DRIVER_LABEL: Record<Driver, string> = {
  time: "Time saved",
  costAvoided: "Cost avoided",
  revenue: "Revenue gained",
};

/** Rows the seller can delete: anything not required by a driver or the offer. */
const OPTIONAL = new Set<AssumptionKey>([
  "time.workingWeeksPerYear",
  "time.loadFactor",
  "time.hoursPerYear",
  "costAvoided.toolsReplaced",
  "costAvoided.hiresAvoided",
  "costAvoided.contractorSpendCut",
  "offer.flatAnnualFee",
  "offer.pricePerSeatAnnual",
  "offer.seats",
]);

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status}).`);
  return json as T;
}

export function Workspace({ samples }: { samples: Sample[] }) {
  const [notes, setNotes] = useState("");
  const [table, setTable] = useState<DraftTable | null>(null);
  const [narrative, setNarrative] = useState<NarrativeResponse | null>(null);
  const [busy, setBusy] = useState<"extract" | "narrative" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function extract() {
    setBusy("extract");
    setError(null);
    setNarrative(null);
    try {
      setTable(await post<DraftTable>("/api/extract", { notes }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function writeNarrative() {
    if (!table) return;
    setBusy("narrative");
    setError(null);
    try {
      // The route's schema drops the UI-only fields (warnings, derivation).
      setNarrative(await post<NarrativeResponse>("/api/narrative", { assumptions: table.rows, drivers: table.drivers }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const update = (next: DraftTable) => {
    setTable(next);
    setNarrative(null); // any change invalidates the narrative
  };

  return (
    <div className="mt-10 space-y-10">
      <section>
        <h2 className="text-lg font-semibold">1. Paste discovery notes</h2>
        <div className="mt-2 flex flex-wrap gap-2 text-sm">
          <span className="text-neutral-500">Or load a mock call:</span>
          {samples.map((s) => (
            <button key={s.id} type="button" onClick={() => setNotes(s.notes)} className="rounded border border-neutral-300 px-2 py-0.5 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-900">
              {s.id}
            </button>
          ))}
        </div>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={10}
          placeholder="Paste the call transcript or your notes…"
          className="mt-3 w-full rounded-md border border-neutral-300 bg-transparent p-3 font-mono text-sm dark:border-neutral-700"
        />
        <button
          type="button"
          onClick={extract}
          disabled={busy !== null || notes.trim().length < 20}
          className="mt-3 rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 dark:bg-white dark:text-neutral-900"
        >
          {busy === "extract" ? "Reading the notes…" : "Extract assumptions"}
        </button>
      </section>

      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-100">{error}</p>}

      {table && <AssumptionsStep table={table} onChange={update} />}

      {table && (
        <NarrativeStep table={table} narrative={narrative} busy={busy === "narrative"} disabled={busy !== null} onWrite={writeNarrative} />
      )}
    </div>
  );
}

function AssumptionsStep({ table, onChange }: { table: DraftTable; onChange: (t: DraftTable) => void }) {
  const setRow = (key: AssumptionKey, patch: Partial<DraftAssumption>) =>
    onChange({ ...table, rows: table.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) });

  const toggleDriver = (d: Driver) => {
    if (table.drivers.includes(d)) {
      const drivers = table.drivers.filter((x) => x !== d);
      const rows = table.rows.filter((r) => SPEC_BY_KEY.get(r.key)!.driver !== d);
      onChange({ ...table, drivers, rows });
    } else {
      const have = new Set(table.rows.map((r) => r.key));
      const added = rowsForDriver(d).filter((k) => !have.has(k)).map((k) => (k.startsWith("time.") && OPTIONAL.has(k) ? defaultRow(k) : emptyRow(k, "Added by you.")));
      onChange({ ...table, drivers: [...table.drivers, d], rows: sortRows([...table.rows, ...added]) });
    }
  };

  const present = new Set(table.rows.map((r) => r.key));
  const addable = KEY_SPECS.filter((s) => !present.has(s.key) && (s.driver === "offer" || table.drivers.includes(s.driver as Driver)));

  return (
    <section>
      <h2 className="text-lg font-semibold">2. Confirm every assumption</h2>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
        Claude proposed these from the notes. Nothing reaches the ROI engine until you confirm each row.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
        <span className="text-neutral-500">Value drivers:</span>
        {(["time", "costAvoided", "revenue"] as Driver[]).map((d) => (
          <label key={d} className="flex items-center gap-1.5">
            <input type="checkbox" checked={table.drivers.includes(d)} onChange={() => toggleDriver(d)} />
            {DRIVER_LABEL[d]}
          </label>
        ))}
      </div>

      {table.unquantifiedClaims.length > 0 && (
        <div className="mt-4 rounded-md bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <p className="font-medium">Kept out of the math</p>
          <ul className="mt-1 list-disc pl-5">
            {table.unquantifiedClaims.map((c) => (
              <li key={c.quote}>
                “{c.quote}” <span className="opacity-75">— {c.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="text-neutral-500">
            <tr>
              <th className="py-2 font-medium">Assumption</th>
              <th className="py-2 font-medium">Value</th>
              <th className="py-2 font-medium">Source</th>
              <th className="py-2 font-medium">Confirmed</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r) => (
              <AssumptionRow
                key={r.key}
                row={r}
                onValue={(value) => setRow(r.key, { value, source: "seller", confirmed: false, derivation: undefined, warnings: value === null ? ["Missing."] : [] })}
                onConfirm={(confirmed) => setRow(r.key, { confirmed })}
                onRemove={OPTIONAL.has(r.key) ? () => onChange({ ...table, rows: table.rows.filter((x) => x.key !== r.key) }) : undefined}
              />
            ))}
          </tbody>
        </table>
      </div>

      {addable.length > 0 && (
        <select
          className="mt-3 rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-700"
          value=""
          onChange={(e) => {
            const k = e.target.value as AssumptionKey;
            if (k) onChange({ ...table, rows: sortRows([...table.rows, emptyRow(k, "Added by you.")]) });
          }}
        >
          <option value="">+ Add a row…</option>
          {addable.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
      )}
    </section>
  );
}

const sortRows = (rows: DraftAssumption[]) => {
  const order = new Map(KEY_SPECS.map((s, i) => [s.key, i]));
  return [...rows].sort((a, b) => order.get(a.key)! - order.get(b.key)!);
};

function AssumptionRow({
  row,
  onValue,
  onConfirm,
  onRemove,
}: {
  row: DraftAssumption;
  onValue: (v: number | null) => void;
  onConfirm: (c: boolean) => void;
  onRemove?: () => void;
}) {
  const share = row.unit === "share";
  const shown = row.value === null ? "" : String(share ? Math.round(row.value * 10000) / 100 : row.value);
  const [text, setText] = useState(shown);
  const [prev, setPrev] = useState(shown);
  if (shown !== prev) {
    setPrev(shown);
    setText(shown);
  }

  const commit = (t: string) => {
    const n = t.trim() === "" ? null : Number(t.replace(/[$,%\s]/g, ""));
    if (n !== null && !Number.isFinite(n)) return;
    const value = n === null ? null : share ? n / 100 : n;
    if (value !== row.value) onValue(value);
  };

  return (
    <tr className="border-t border-neutral-200 align-top dark:border-neutral-800">
      <td className="py-2 pr-3">
        <div className="font-medium">{row.label}</div>
        <div className="text-xs text-neutral-500">{share ? "%" : row.unit}</div>
      </td>
      <td className="py-2 pr-3">
        <input
          value={text}
          inputMode="decimal"
          onChange={(e) => setText(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          placeholder="Missing"
          className={`w-32 rounded border bg-transparent px-2 py-1 ${row.value === null ? "border-amber-500" : "border-neutral-300 dark:border-neutral-700"}`}
        />
      </td>
      <td className="max-w-md py-2 pr-3 text-xs">
        {row.source === "quote" && row.quote && <p className="italic">“{row.quote}”</p>}
        {row.source === "default" && <p>{row.citation}</p>}
        {row.source === "seller" && row.value !== null && <p>Entered by you{row.quote ? ` (notes said: “${row.quote}”)` : ""}</p>}
        {row.derivation && row.source === "quote" && <p className="mt-1 text-neutral-500">Code: {row.derivation}</p>}
        {row.warnings.map((w) => (
          <p key={w} className="mt-1 text-amber-700 dark:text-amber-300">{w}</p>
        ))}
      </td>
      <td className="py-2 pr-3">
        <input type="checkbox" aria-label={`Confirm ${row.label}`} checked={row.confirmed} disabled={row.value === null} onChange={(e) => onConfirm(e.target.checked)} />
      </td>
      <td className="py-2 text-right">
        {onRemove && (
          <button type="button" onClick={onRemove} className="text-xs text-neutral-500 hover:underline">
            Remove
          </button>
        )}
      </td>
    </tr>
  );
}

function NarrativeStep({
  table,
  narrative,
  busy,
  disabled,
  onWrite,
}: {
  table: DraftTable;
  narrative: NarrativeResponse | null;
  busy: boolean;
  disabled: boolean;
  onWrite: () => void;
}) {
  const problems = useMemo(
    () => (table.drivers.length ? findProblems(table.rows, table.drivers) : ["Pick at least one value driver."]),
    [table],
  );
  const preview = useMemo(() => {
    if (problems.length) return null;
    try {
      return runCase(table.rows, table.drivers);
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [table, problems]);

  return (
    <section>
      <h2 className="text-lg font-semibold">3. Business case</h2>
      {problems.length > 0 && (
        <div className="mt-3 rounded-md bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <p className="font-medium">Blocked until these are fixed:</p>
          <ul className="mt-1 list-disc pl-5">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      {preview && "error" in preview && <p className="mt-3 text-sm text-red-700">{preview.error}</p>}
      {preview && "table" in preview && (
        <>
          <ResultsTable rows={preview.table.filter((r) => r.section !== "Inputs")} />
          <button
            type="button"
            onClick={onWrite}
            disabled={disabled}
            className="mt-4 rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 dark:bg-white dark:text-neutral-900"
          >
            {busy ? "Writing…" : narrative ? "Rewrite CFO narrative" : "Write CFO narrative"}
          </button>
        </>
      )}
      {narrative && <NarrativeView data={narrative} />}
    </section>
  );
}

function ResultsTable({ rows }: { rows: TableRow[] }) {
  return (
    <table className="mt-3 w-full text-left text-sm">
      <tbody>
        {rows.map((r) => (
          <tr key={r.label} className="border-t border-neutral-200 dark:border-neutral-800">
            <td className="py-1.5 pr-3 text-neutral-600 dark:text-neutral-400">{r.label}</td>
            <td className="py-1.5 font-medium tabular-nums">{r.display}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function NarrativeView({ data }: { data: NarrativeResponse }) {
  const { narrative, check } = data;
  const bad = new Set(check.problems.map((p) => p.text));
  return (
    <article className="mt-6 rounded-lg border border-neutral-200 p-6 dark:border-neutral-800">
      {check.ok ? (
        <p className="mb-4 rounded bg-green-50 px-3 py-2 text-xs text-green-900 dark:bg-green-950 dark:text-green-100">
          Number check passed: all {check.checked} numbers appear in the results table.
        </p>
      ) : (
        <div className="mb-4 rounded bg-red-50 px-3 py-2 text-xs text-red-900 dark:bg-red-950 dark:text-red-100">
          <p className="font-medium">Rejected: not CFO-ready. These numbers are not in the results table:</p>
          <ul className="mt-1 list-disc pl-5">
            {check.problems.map((p, i) => (
              <li key={i}>
                “{p.text}” — {p.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
      <h3 className="text-xl font-semibold">
        <Highlight text={narrative.headline} bad={bad} />
      </h3>
      {narrative.sections.map((s) => (
        <div key={s.heading} className="mt-4">
          <h4 className="font-semibold">{s.heading}</h4>
          <p className="mt-1 leading-relaxed">
            <Highlight text={s.body} bad={bad} />
          </p>
        </div>
      ))}
    </article>
  );
}

/** Marks flagged numbers in red so the seller can see them in context. */
function Highlight({ text, bad }: { text: string; bad: Set<string> }) {
  if (!bad.size) return <>{text}</>;
  const escaped = [...bad].map((b) => b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = text.split(new RegExp(`(${escaped.join("|")})`, "g"));
  return (
    <>
      {parts.map((p, i) =>
        bad.has(p) ? (
          <mark key={i} className="bg-red-200 text-red-950">
            {p}
          </mark>
        ) : (
          p
        ),
      )}
    </>
  );
}
