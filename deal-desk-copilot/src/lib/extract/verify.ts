import type { Assumption, AssumptionKey, Driver } from "../roi/assumptions";
import { evaluate, groundingProblem, nearlyEqual, numbersInQuote } from "./formula";
import { DRIVER_KEYS, KEY_META, OFFER_KEYS, OPTIONAL_KEYS } from "./keys";
import type { ExtractedRow } from "./schema";

/** An assumptions-table row plus what the seller needs to see to judge it. */
export interface ReviewRow extends Assumption {
  /** Arithmetic code ran to get the value from the quote. */
  formula?: string;
  /** Why the value is missing, in plain language. */
  flag?: string;
  /** A quote the AI offered that failed verification, shown as a hint only. */
  rejectedQuote?: string;
  /** Optional rows (individual cost lines) can be removed from the table. */
  optional?: boolean;
}

/** Straight quotes, single spaces, no markdown bold: how we compare quotes to notes. */
export function normalize(s: string): string {
  return s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function quoteInNotes(quote: string, notes: string): boolean {
  const q = normalize(quote);
  return q.length > 0 && normalize(notes).includes(q);
}

const missing = (key: AssumptionKey, flag: string, rejectedQuote?: string): ReviewRow => ({
  key,
  label: KEY_META[key].label,
  value: null,
  unit: KEY_META[key].unit,
  source: "seller",
  confirmed: false,
  flag,
  ...(rejectedQuote ? { rejectedQuote } : {}),
});

/** Checks one model row against the notes. Returns a quoted row, or a missing row with the reason. */
export function verifyRow(row: ExtractedRow, notes: string): ReviewRow {
  const { key } = row;
  if (row.value === null) return missing(key, "Not stated in the notes.", row.quote ?? undefined);
  if (!row.quote?.trim()) return missing(key, "The AI gave a number with no quote, so it was dropped.");
  if (!quoteInNotes(row.quote, notes)) {
    return missing(key, "The AI's quote isn't in the notes word for word, so it was dropped.", row.quote);
  }
  if (!Number.isFinite(row.value) || row.value < 0) {
    return missing(key, "The AI gave an invalid number, so it was dropped.", row.quote);
  }

  const formula = row.formula?.trim() || undefined;
  if (formula) {
    let result;
    try {
      result = evaluate(formula);
    } catch (e) {
      return missing(key, `The AI's math "${formula}" couldn't be checked (${(e as Error).message}).`, row.quote);
    }
    if (!nearlyEqual(result.value, row.value)) {
      return missing(key, `The AI's math "${formula}" equals ${+result.value.toPrecision(4)}, not ${row.value}.`, row.quote);
    }
    const problem = groundingProblem(result.operands, row.quote);
    if (problem) return missing(key, `The AI's math "${formula}" ${problem}.`, row.quote);
  } else if (!numbersInQuote(row.quote).some((n) => nearlyEqual(n, row.value!))) {
    return missing(key, `The quote doesn't state ${row.value}, so it was dropped.`, row.quote);
  }

  return {
    key,
    label: KEY_META[key].label,
    value: row.value,
    unit: KEY_META[key].unit,
    source: "quote",
    quote: row.quote.trim(),
    confirmed: false,
    ...(formula ? { formula } : {}),
  };
}

export interface VerifiedExtraction {
  /** Value-driver rows for the assumptions table. */
  rows: ReviewRow[];
  /** Offer terms found in the notes, used only to cross-check the seller's form. */
  offerFromNotes: ReviewRow[];
}

/**
 * Turns raw model output into table rows. Every required input for the chosen
 * drivers gets a row; anything unverified becomes a missing row.
 */
export function verifyExtraction(raw: ExtractedRow[], notes: string, drivers: Driver[]): VerifiedExtraction {
  const byKey = new Map<AssumptionKey, ReviewRow>();
  for (const r of raw) {
    if (byKey.get(r.key)?.value != null) continue; // keep the first verified value per key
    byKey.set(r.key, verifyRow(r, notes));
  }
  const get = (k: AssumptionKey) => byKey.get(k) ?? missing(k, "Not stated in the notes.");

  const rows: ReviewRow[] = [];
  for (const d of drivers) {
    const keys = DRIVER_KEYS[d];
    if (d === "costAvoided") {
      const found = keys.map(get).filter((r) => r.value !== null);
      // Any one cost line is enough. If none was found, show all three so the seller can fill one.
      const lines = found.length ? found : keys.map(get);
      rows.push(...lines.map((r) => ({ ...r, optional: OPTIONAL_KEYS.has(r.key) })));
    } else {
      rows.push(...keys.map(get));
    }
  }

  const offerFromNotes = OFFER_KEYS.map((k) => byKey.get(k)).filter(
    (r): r is ReviewRow => r !== undefined && r.value !== null,
  );
  return { rows, offerFromNotes };
}
