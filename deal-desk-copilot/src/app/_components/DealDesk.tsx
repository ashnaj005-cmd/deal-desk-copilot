"use client";

import { useState } from "react";
import { crossCheckOffer, offerRows, type OfferForm } from "@/lib/extract/offer";
import type { ReviewRow } from "@/lib/extract/verify";
import type { RenderedNarrative } from "@/lib/narrative/check";
import type { Driver } from "@/lib/roi";
import type { Sample } from "../samples";
import { AssumptionsTable } from "./AssumptionsTable";
import { NotesForm, type DealForm } from "./NotesForm";
import { ResultsView } from "./ResultsView";

type Stage = "input" | "review" | "results";

const EMPTY_OFFER: OfferForm = { pricing: "seat", pricePerSeatAnnual: null, seats: null, implementationCost: 0 };

export function DealDesk({ samples }: { samples: Sample[] }) {
  const [stage, setStage] = useState<Stage>("input");
  const [form, setForm] = useState<DealForm>({ notes: "", drivers: ["time"], offer: EMPTY_OFFER });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [narrative, setNarrative] = useState<RenderedNarrative | null>(null);

  // The narrative describes one confirmed table. Any change to the table clears it.
  const updateRows = (next: ReviewRow[]) => {
    setRows(next);
    setNarrative(null);
  };

  async function extract() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: form.notes, drivers: form.drivers }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Extraction failed (${res.status}).`);
      const offer = offerRows(form.offer);
      updateRows([...(data.rows as ReviewRow[]), ...offer]);
      setWarnings(crossCheckOffer(offer, data.offerFromNotes as ReviewRow[]));
      setDrivers(form.drivers);
      setStage("review");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-8">
      <Steps stage={stage} />
      {stage === "input" && (
        <NotesForm value={form} onChange={setForm} onSubmit={extract} loading={loading} error={error} samples={samples} />
      )}
      {stage === "review" && (
        <AssumptionsTable
          rows={rows}
          drivers={drivers}
          warnings={warnings}
          onChange={updateRows}
          onBack={() => setStage("input")}
          onBuild={() => setStage("results")}
        />
      )}
      {stage === "results" && (
        <ResultsView
          rows={rows}
          drivers={drivers}
          narrative={narrative}
          onNarrative={setNarrative}
          onBack={() => setStage("review")}
        />
      )}
    </div>
  );
}

function Steps({ stage }: { stage: Stage }) {
  const steps: [Stage, string][] = [
    ["input", "1. Notes and offer"],
    ["review", "2. Confirm assumptions"],
    ["results", "3. Business case"],
  ];
  return (
    <ol className="mb-6 flex flex-wrap gap-x-6 gap-y-1 text-sm">
      {steps.map(([s, label]) => (
        <li
          key={s}
          aria-current={s === stage ? "step" : undefined}
          className={s === stage ? "font-semibold" : "text-neutral-500"}
        >
          {label}
        </li>
      ))}
    </ol>
  );
}
