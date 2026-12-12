"use client";

import { useMemo, useState } from "react";
import type { ExtractedAssumption, ExtractionResult } from "@/lib/ai/extraction";
import { buildMarkdown, exportFileName } from "@/lib/export";
import { buildBusinessCase, findProblems, sensitivity, toDealInputs, type Driver } from "@/lib/roi";
import { AssumptionsCard } from "./AssumptionsCard";
import { CaseCard } from "./CaseCard";
import { OnePager } from "./OnePager";
import { ExportCard, NarrativeCard, ObjectionsCard, type NarrativeData, type ObjectionsData } from "./Outputs";
import { Badge, Button, Callout, Card, cx, StepNav, type StepState } from "./ui";

interface Sample {
  id: string;
  title: string;
  text: string;
}

type Busy = "extract" | "narrative" | "objections" | null;

/** Rows that belong to an active driver, plus the offer. */
const inScope = (a: ExtractedAssumption, drivers: Driver[]) => {
  const group = a.key.split(".")[0];
  return group === "offer" || drivers.includes(group as Driver);
};

const CODE_KEY = "deal-desk-access-code";

class AccessCodeError extends Error {}

async function post<T>(url: string, body: unknown): Promise<T> {
  const code = typeof window !== "undefined" ? localStorage.getItem(CODE_KEY) : null;
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...(code ? { "x-access-code": code } : {}) },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.code === "access_code_required") {
    if (code) localStorage.removeItem(CODE_KEY);
    throw new AccessCodeError(code ? "That access code didn't work." : "This demo needs an access code.");
  }
  if (!res.ok) {
    const extra = Array.isArray(data.problems) ? ` ${data.problems.join(" ")}` : "";
    throw new Error((data.error ?? `Request failed (${res.status}).`) + extra);
  }
  return data as T;
}

const today = () => new Date().toISOString().slice(0, 10);

export function Copilot({ samples }: { samples: Sample[] }) {
  const [notes, setNotes] = useState("");
  const [brief, setBrief] = useState("");
  const [showBrief, setShowBrief] = useState(false);
  const [dealName, setDealName] = useState("");
  const [editingNotes, setEditingNotes] = useState(true);
  const [extraction, setExtraction] = useState<ExtractionResult | null>(null);
  const [rows, setRows] = useState<ExtractedAssumption[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [needCode, setNeedCode] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [narrative, setNarrative] = useState<NarrativeData | null>(null);
  const [objections, setObjections] = useState<ObjectionsData | null>(null);

  const table = useMemo(() => rows.filter((r) => inScope(r, drivers)), [rows, drivers]);
  const problems = useMemo(
    () => (drivers.length ? findProblems(table, drivers) : ["Turn on at least one value driver."]),
    [table, drivers],
  );
  const computed = useMemo(() => {
    if (problems.length) return null;
    try {
      const inputs = toDealInputs(table, drivers);
      return { result: buildBusinessCase(inputs), sens: sensitivity(inputs) };
    } catch {
      return null;
    }
  }, [problems, table, drivers]);

  const name = dealName.trim() || "Untitled deal";
  const narrativeOk = !!narrative?.check.ok;

  const current = !extraction ? 0 : !computed ? 1 : !narrativeOk ? 3 : 4;
  const stepState = (i: number): StepState => (i === current ? "current" : i < current ? "done" : "todo");
  const steps = ["Notes", "Confirm", "Case", "Narrative", "Export"].map((label, i) => ({
    id: ["notes", "confirm", "case", "narrative", "export"][i],
    label,
    state: stepState(i),
  }));

  function fail(err: unknown, fallback: string) {
    if (err instanceof AccessCodeError) setNeedCode(true);
    setError(err instanceof Error ? err.message : fallback);
  }

  function saveCode() {
    if (!codeInput.trim()) return;
    localStorage.setItem(CODE_KEY, codeInput.trim());
    setCodeInput("");
    setNeedCode(false);
    setError(null);
  }

  /** Any change to the inputs invalidates what the AI wrote from them. */
  function clearOutputs() {
    setNarrative(null);
    setObjections(null);
  }

  function loadSample(s: Sample) {
    setNotes(s.text);
    setDealName(s.title);
    setEditingNotes(true);
    setExtraction(null);
    setRows([]);
    clearOutputs();
    setError(null);
  }

  async function extract() {
    setBusy("extract");
    setError(null);
    clearOutputs();
    try {
      const data = await post<ExtractionResult>("/api/extract", { notes });
      setExtraction(data);
      setRows(data.assumptions);
      setDrivers(data.drivers);
      setEditingNotes(false);
    } catch (err) {
      fail(err, "Extraction failed.");
    } finally {
      setBusy(null);
    }
  }

  function editValue(r: ExtractedAssumption, raw: string) {
    const parsed = raw.trim() === "" ? null : Number(raw);
    if (parsed !== null && !Number.isFinite(parsed)) return;
    const value = parsed !== null && r.unit === "share" ? parsed / 100 : parsed;
    clearOutputs();
    // A seller edit replaces the quote as the source, and needs confirming again.
    setRows((prev) =>
      prev.map((x) =>
        x.key === r.key ? { ...x, value, source: "seller", quote: undefined, conversion: undefined, confirmed: false } : x,
      ),
    );
  }

  const requestBody = () => ({
    dealName: name,
    brief: brief.trim() || undefined,
    drivers,
    assumptions: table.map(({ key, label, value, unit, source, quote, citation, confirmed }) => ({
      key, label, value, unit, source, quote, citation, confirmed,
    })),
  });

  async function run<T>(kind: Exclude<Busy, null>, url: string, set: (d: T) => void) {
    setBusy(kind);
    setError(null);
    try {
      set(await post<T>(url, requestBody()));
    } catch (err) {
      fail(err, "Request failed.");
    } finally {
      setBusy(null);
    }
  }

  function downloadMarkdown() {
    if (!computed || !narrative) return;
    const md = buildMarkdown({
      dealName: name,
      date: today(),
      assumptions: table,
      ...computed,
      narrative: narrative.narrative,
      objections: objections?.objections,
    });
    const url = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: exportFileName(name, "md") });
    a.click();
    URL.revokeObjectURL(url);
  }

  function savePdf() {
    // The browser names the PDF after the document title.
    const prev = document.title;
    document.title = exportFileName(name, "pdf").replace(/\.pdf$/, "");
    window.print();
    document.title = prev;
  }

  const words = notes.trim() ? notes.trim().split(/\s+/).length : 0;

  return (
    <>
      <div className="print:hidden">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink-2">
            <span className="text-accent">◆</span> Deal Desk Copilot
          </p>
          <StepNav steps={steps} />
        </header>

        <div className="mt-10">
          <h1 className="text-4xl font-semibold tracking-tight text-ink">
            {extraction ? name : "Discovery notes in, a CFO-ready case out"}
          </h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">
            Every number traces to a quote from the call or a value you entered. The AI handles the words, the code
            handles the math, and nothing reaches the ROI engine until you confirm it.
          </p>
        </div>

        <div className="mt-8 space-y-5">
          {/* Notes */}
          {editingNotes ? (
            <Card id="notes" title="Discovery notes" aside={words ? `${words.toLocaleString()} words` : undefined}>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs text-muted">Try a mock call</span>
                {samples.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => loadSample(s)}
                    className={cx(
                      "rounded-full border px-3 py-1 text-xs transition-colors",
                      dealName === s.title
                        ? "border-accent-line bg-accent-soft text-accent"
                        : "border-line text-ink-2 hover:border-line-strong hover:bg-canvas",
                    )}
                  >
                    {s.title}
                  </button>
                ))}
              </div>
              <input
                value={dealName}
                onChange={(e) => setDealName(e.target.value)}
                placeholder="Deal name, e.g. Acme × Globex"
                className="mt-4 w-full rounded-lg border border-line-strong px-3.5 py-2.5 text-sm outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent-soft"
              />
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={10}
                placeholder="Paste call notes or a transcript…"
                className="mt-3 w-full rounded-lg border border-line-strong px-3.5 py-3 font-mono text-[13px] leading-6 outline-none placeholder:font-sans placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent-soft"
              />

              {showBrief ? (
                <div className="mt-3">
                  <label className="text-xs font-medium text-ink-2" htmlFor="brief">
                    GTM Brief <span className="font-normal text-muted">(optional context, never a source of numbers)</span>
                  </label>
                  <textarea
                    id="brief"
                    value={brief}
                    onChange={(e) => {
                      setBrief(e.target.value);
                      clearOutputs();
                    }}
                    rows={6}
                    placeholder="Paste the account brief: company summary, priorities, contacts…"
                    className="mt-1.5 w-full rounded-lg border border-line-strong px-3.5 py-3 text-[13px] leading-6 outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent-soft"
                  />
                </div>
              ) : (
                <button onClick={() => setShowBrief(true)} className="mt-3 text-sm font-medium text-accent hover:underline">
                  + Add a GTM Brief
                </button>
              )}

              <div className="mt-5 flex items-center gap-3 border-t border-line pt-5">
                <Button onClick={extract} loading={busy === "extract"} disabled={busy !== null || notes.trim().length < 40}>
                  {busy === "extract" ? "Reading the notes…" : "Extract assumptions"}
                </Button>
                {busy === "extract" ? (
                  <span className="text-sm text-muted">Usually 10–20 seconds.</span>
                ) : extraction ? (
                  <Button variant="ghost" onClick={() => setEditingNotes(false)}>
                    Cancel
                  </Button>
                ) : null}
              </div>
            </Card>
          ) : (
            <section
              id="notes"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-6 py-4 shadow-card"
            >
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium text-ink">Discovery notes</span>
                <span className="text-muted">· {words.toLocaleString()} words</span>
                {brief.trim() && <Badge tone="accent">GTM Brief attached</Badge>}
              </div>
              <Button variant="ghost" onClick={() => setEditingNotes(true)}>
                Edit notes
              </Button>
            </section>
          )}

          {needCode ? (
            <Card title="Access code">
              <p className="text-sm text-muted">
                {error} Enter the code you were given, then run the step again.
              </p>
              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  saveCode();
                }}
              >
                <input
                  type="password"
                  autoComplete="off"
                  aria-label="Access code"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  className="w-56 rounded-lg border border-line-strong px-3 py-2 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft"
                />
                <Button type="submit" disabled={!codeInput.trim()}>
                  Save code
                </Button>
              </form>
            </Card>
          ) : (
            error && (
              <div role="alert">
                <Callout tone="bad" title="Something went wrong">
                  {error}
                </Callout>
              </div>
            )
          )}

          {extraction && (
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <AssumptionsCard
                rows={table}
                drivers={drivers}
                vagueClaims={extraction.vagueClaims}
                problems={problems}
                onToggleDriver={(d) => {
                  clearOutputs();
                  setDrivers((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
                }}
                onEditValue={editValue}
                onConfirm={(key, confirmed) => {
                  clearOutputs();
                  setRows((prev) => prev.map((r) => (r.key === key ? { ...r, confirmed } : r)));
                }}
                onConfirmAll={() => {
                  clearOutputs();
                  setRows((prev) => prev.map((r) => (inScope(r, drivers) && r.value !== null ? { ...r, confirmed: true } : r)));
                }}
              />
              <div className="lg:sticky lg:top-6">
                <CaseCard
                  result={computed?.result ?? null}
                  sens={computed?.sens ?? null}
                  confirmed={table.filter((r) => r.confirmed).length}
                  total={table.length}
                  blockers={problems.length}
                />
              </div>
            </div>
          )}

          {computed && (
            <>
              <NarrativeCard
                data={narrative}
                busy={busy === "narrative"}
                disabled={busy !== null}
                onWrite={() => run<NarrativeData>("narrative", "/api/narrative", setNarrative)}
              />
              <ObjectionsCard
                data={objections}
                busy={busy === "objections"}
                disabled={busy !== null}
                onPrepare={() => run<ObjectionsData>("objections", "/api/objections", setObjections)}
              />
              <ExportCard
                ready={narrativeOk}
                reason={
                  narrative
                    ? "The narrative failed the number check, so export is blocked. Rewrite it first."
                    : "Write the narrative first. Export includes it, the scenarios, every assumption with its source, and any CFO questions you prepared."
                }
                onMarkdown={downloadMarkdown}
                onPdf={savePdf}
              />
            </>
          )}
        </div>
      </div>

      {computed && narrative && narrativeOk && (
        <OnePager
          dealName={name}
          date={today()}
          assumptions={table}
          result={computed.result}
          sens={computed.sens}
          narrative={narrative.narrative}
          objections={objections?.objections ?? []}
        />
      )}
    </>
  );
}
