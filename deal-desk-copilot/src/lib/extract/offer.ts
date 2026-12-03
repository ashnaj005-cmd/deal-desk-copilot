import type { AssumptionKey } from "../roi/assumptions";
import { formatUsd } from "../format";
import { KEY_META } from "./keys";
import type { ReviewRow } from "./verify";

/** What the seller types into the offer fields. */
export type OfferForm =
  | { pricing: "seat"; pricePerSeatAnnual: number | null; seats: number | null; implementationCost: number | null }
  | { pricing: "flat"; flatAnnualFee: number | null; implementationCost: number | null };

const sellerRow = (key: AssumptionKey, value: number | null): ReviewRow => ({
  key,
  label: KEY_META[key].label,
  value,
  unit: KEY_META[key].unit,
  source: "seller",
  // The seller typed these on the form, so they count as confirmed once filled in.
  confirmed: value !== null,
});

/** The seller's offer as table rows. The form is the source of truth for pricing. */
export function offerRows(form: OfferForm): ReviewRow[] {
  const impl = sellerRow("offer.implementationCost", form.implementationCost ?? 0);
  if (form.pricing === "flat") return [sellerRow("offer.flatAnnualFee", form.flatAnnualFee), impl];
  return [sellerRow("offer.pricePerSeatAnnual", form.pricePerSeatAnnual), sellerRow("offer.seats", form.seats), impl];
}

const show = (key: AssumptionKey, v: number) => (key === "offer.seats" ? `${v} seats` : formatUsd(v));

/** Warnings where the notes state different offer terms than the form. */
export function crossCheckOffer(form: ReviewRow[], fromNotes: ReviewRow[]): string[] {
  const warnings: string[] = [];
  const formByKey = new Map(form.map((r) => [r.key, r]));
  for (const n of fromNotes) {
    if (n.value === null) continue;
    const f = formByKey.get(n.key);
    if (!f) {
      if (n.key !== "offer.implementationCost") {
        warnings.push(`The notes mention a ${KEY_META[n.key].label.toLowerCase()} of ${show(n.key, n.value)} ("${n.quote}"), but the form uses a different pricing model.`);
      }
    } else if (f.value !== null && Math.abs(f.value - n.value) > 1e-9) {
      warnings.push(`${KEY_META[n.key].label}: the form says ${show(n.key, f.value)}, but the notes say ${show(n.key, n.value)} ("${n.quote}").`);
    }
  }
  return warnings;
}
