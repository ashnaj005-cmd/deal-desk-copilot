"use client";

import { ALL_DRIVERS, DRIVER_LABELS } from "@/lib/extract/keys";
import type { OfferForm } from "@/lib/extract/offer";
import type { Driver } from "@/lib/roi";
import type { Sample } from "../samples";
import { NumberInput } from "./NumberInput";

export interface DealForm {
  notes: string;
  drivers: Driver[];
  offer: OfferForm;
}

const DRIVER_HELP: Record<Driver, string> = {
  time: "Hours people get back",
  costAvoided: "Tools, hires, or contractors the buyer stops paying for",
  revenue: "Extra deals won (left out of the conservative case)",
};

function offerProblem(o: OfferForm): string | null {
  if (o.pricing === "flat") return o.flatAnnualFee === null ? "Enter the annual fee." : null;
  return o.pricePerSeatAnnual === null || o.seats === null ? "Enter the seat price and seat count." : null;
}

export function NotesForm({
  value,
  onChange,
  onSubmit,
  loading,
  error,
  samples,
}: {
  value: DealForm;
  onChange: (f: DealForm) => void;
  onSubmit: () => void;
  loading: boolean;
  error: string | null;
  samples: Sample[];
}) {
  const { notes, drivers, offer } = value;
  const setOffer = (patch: Partial<OfferForm>) => onChange({ ...value, offer: { ...offer, ...patch } as OfferForm });
  const toggleDriver = (d: Driver) =>
    onChange({ ...value, drivers: drivers.includes(d) ? drivers.filter((x) => x !== d) : [...drivers, d] });

  const blocker = !notes.trim()
    ? "Paste your discovery notes."
    : drivers.length === 0
      ? "Pick at least one value driver."
      : offerProblem(offer);

  return (
    <form
      className="space-y-8"
      onSubmit={(e) => {
        e.preventDefault();
        if (!blocker && !loading) onSubmit();
      }}
    >
      <section>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <label htmlFor="notes" className="font-medium">
            Discovery notes
          </label>
          <select
            aria-label="Load a sample call"
            className="rounded-md border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-700"
            value=""
            onChange={(e) => {
              const s = samples.find((x) => x.id === e.target.value);
              if (s) onChange({ notes: s.notes, drivers: s.drivers, offer: s.offer });
            }}
          >
            <option value="">Load a sample call…</option>
            {samples.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </div>
        <textarea
          id="notes"
          rows={12}
          value={notes}
          onChange={(e) => onChange({ ...value, notes: e.target.value })}
          placeholder="Paste your call notes or transcript here."
          className="mt-2 w-full rounded-md border border-neutral-300 bg-transparent p-3 font-mono text-sm dark:border-neutral-700"
        />
      </section>

      <fieldset>
        <legend className="font-medium">Value drivers</legend>
        <p className="text-sm text-neutral-500">Pick 1–3. Claude only looks for the inputs these need.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {ALL_DRIVERS.map((d) => (
            <label
              key={d}
              className="flex cursor-pointer gap-3 rounded-md border border-neutral-200 p-3 has-[:checked]:border-neutral-900 dark:border-neutral-800 dark:has-[:checked]:border-neutral-100"
            >
              <input type="checkbox" checked={drivers.includes(d)} onChange={() => toggleDriver(d)} className="mt-1" />
              <span>
                <span className="block font-medium">{DRIVER_LABELS[d]}</span>
                <span className="block text-sm text-neutral-500">{DRIVER_HELP[d]}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="font-medium">Your offer</legend>
        <p className="text-sm text-neutral-500">
          This is what the case uses. If your notes state a different price, you&apos;ll get a warning.
        </p>
        <div className="mt-3 flex gap-4 text-sm">
          {(["seat", "flat"] as const).map((p) => (
            <label key={p} className="flex items-center gap-2">
              <input
                type="radio"
                name="pricing"
                checked={offer.pricing === p}
                onChange={() =>
                  onChange({
                    ...value,
                    offer:
                      p === "flat"
                        ? { pricing: "flat", flatAnnualFee: null, implementationCost: offer.implementationCost }
                        : { pricing: "seat", pricePerSeatAnnual: null, seats: null, implementationCost: offer.implementationCost },
                  })
                }
              />
              {p === "seat" ? "Per seat" : "Flat annual fee"}
            </label>
          ))}
        </div>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          {offer.pricing === "seat" ? (
            <>
              <Field label="Price per seat (USD/year)">
                <NumberInput value={offer.pricePerSeatAnnual} onChange={(v) => setOffer({ pricePerSeatAnnual: v })} />
              </Field>
              <Field label="Seats">
                <NumberInput value={offer.seats} onChange={(v) => setOffer({ seats: v })} />
              </Field>
            </>
          ) : (
            <Field label="Annual fee (USD)">
              <NumberInput value={offer.flatAnnualFee} onChange={(v) => setOffer({ flatAnnualFee: v })} />
            </Field>
          )}
          <Field label="Implementation, one-time (USD)">
            <NumberInput value={offer.implementationCost} onChange={(v) => setOffer({ implementationCost: v })} />
          </Field>
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={!!blocker || loading}
          className="rounded-md bg-neutral-900 px-4 py-2 font-medium text-white disabled:cursor-not-allowed disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900"
        >
          {loading ? "Extracting…" : "Extract assumptions"}
        </button>
        {blocker && <span className="text-sm text-neutral-500">{blocker}</span>}
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-100">
          {error}
        </p>
      )}
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="text-neutral-600 dark:text-neutral-400">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}
