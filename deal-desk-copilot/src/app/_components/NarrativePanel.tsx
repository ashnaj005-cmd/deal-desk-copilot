"use client";

import { useState } from "react";
import type { RenderedNarrative } from "@/lib/narrative/check";
import type { ReviewRow } from "@/lib/extract/verify";
import type { Driver } from "@/lib/roi";

/**
 * Claude writes the words and the server fills in every number from the
 * confirmed table, so each highlighted figure traces back to a row.
 */
export function NarrativePanel({
  rows,
  drivers,
  narrative,
  onNarrative,
}: {
  rows: ReviewRow[];
  drivers: Driver[];
  narrative: RenderedNarrative | null;
  onNarrative: (n: RenderedNarrative | null) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function generate() {
    setLoading(true);
    setError(null);
    setCopied(false);
    try {
      const res = await fetch("/api/narrative", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows, drivers }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `The narrative failed (${res.status}).`);
      onNarrative(data as RenderedNarrative);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function copy() {
    if (!narrative) return;
    try {
      await navigator.clipboard.writeText(narrative.markdown);
      setCopied(true);
    } catch {
      setError("Couldn't copy to the clipboard. Select the text and copy it instead.");
    }
  }

  const button =
    "rounded-md px-4 py-2 font-medium disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <section className="rounded-lg border border-neutral-200 p-5 dark:border-neutral-800">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">CFO narrative</h2>
          <p className="text-sm text-neutral-500">
            Claude writes the words. Every number is filled in from the table above.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {narrative && (
            <button type="button" onClick={copy} className={`${button} border border-neutral-300 dark:border-neutral-700`}>
              {copied ? "Copied" : "Copy as Markdown"}
            </button>
          )}
          <button
            type="button"
            onClick={generate}
            disabled={loading}
            className={`${button} bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900`}
          >
            {loading ? "Writing…" : narrative ? "Regenerate" : "Write CFO narrative"}
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-100">
          {error}
        </p>
      )}

      {narrative && (
        <article className="mt-5 space-y-4" aria-label="CFO narrative">
          {narrative.sections.map((s, i) => (
            <div key={i}>
              <h3 className="font-semibold">{s.heading}</h3>
              <p className="mt-1 leading-relaxed text-neutral-800 dark:text-neutral-200">
                {s.parts.map((p, j) =>
                  "text" in p ? (
                    <span key={j}>{p.text}</span>
                  ) : (
                    <mark
                      key={j}
                      data-token={p.token}
                      title={p.quote ? `${p.meaning}. Buyer said: “${p.quote}”` : p.meaning}
                      className="rounded bg-sky-100 px-0.5 font-medium text-sky-950 tabular-nums dark:bg-sky-900 dark:text-sky-50"
                    >
                      {p.value}
                    </mark>
                  ),
                )}
              </p>
            </div>
          ))}
          <p className="text-xs text-neutral-500">Hover a highlighted number to see where it came from.</p>
        </article>
      )}
    </section>
  );
}
