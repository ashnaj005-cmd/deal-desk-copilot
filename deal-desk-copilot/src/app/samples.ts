import { readFileSync } from "node:fs";
import path from "node:path";
import { ANSWER_KEYS } from "../../fixtures/answer-keys";
import type { OfferForm } from "@/lib/extract/offer";
import type { Driver } from "@/lib/roi";

export interface Sample {
  id: string;
  title: string;
  notes: string;
  drivers: Driver[];
  offer: OfferForm;
}

/** The mock discovery calls, pre-filled the way a seller would enter them. Server-only (reads files). */
export function loadSamples(): Sample[] {
  return ANSWER_KEYS.map((key) => {
    const notes = readFileSync(path.join(process.cwd(), "fixtures", "transcripts", key.transcript), "utf8");
    const title = /^# Discovery call: (.+)$/m.exec(notes)?.[1] ?? key.id;
    const v = (k: string) => key.assumptions.find((a) => a.key === k)?.value ?? null;
    const implementationCost = v("offer.implementationCost");
    const offer: OfferForm =
      v("offer.flatAnnualFee") !== null
        ? { pricing: "flat", flatAnnualFee: v("offer.flatAnnualFee"), implementationCost }
        : { pricing: "seat", pricePerSeatAnnual: v("offer.pricePerSeatAnnual"), seats: v("offer.seats"), implementationCost };
    return { id: key.id, title, notes, drivers: key.drivers, offer };
  });
}
