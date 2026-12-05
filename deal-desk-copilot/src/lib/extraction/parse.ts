import type { Assumption, AssumptionKey, Driver } from "../roi/assumptions";
import { DEFAULTS } from "../roi/scenarios";
import { findNumbers, sameNumber } from "../numbers";
import {
  DEFAULT_ROW_KEYS,
  DRIVER_ROWS,
  KEY_SPECS,
  SPEC_BY_KEY,
  WORKDAYS_PER_WEEK,
  type KeySpec,
} from "./catalog";
import type { Extraction, ExtractedRow } from "./schema";

/** A row of the assumptions table before the seller has confirmed it. */
export interface DraftAssumption extends Assumption {
  /** How code turned the stated number into the engine unit, e.g. "1.5 per day × 5 workdays". */
  derivation?: string;
  /** Things the seller should look at before confirming. */
  warnings: string[];
}

export interface DraftTable {
  drivers: Driver[];
  rows: DraftAssumption[];
  unquantifiedClaims: { quote: string; reason: string }[];
}

/** Makes notes and quotes comparable: drops markdown emphasis, straightens quotes, collapses spaces. */
export function normalizeText(s: string): string {
  return s
    .replace(/\*\*|__/g, "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

const trimQuote = (q: string) => normalizeText(q).replace(/^["'.,…\s]+|["'.,…\s]+$/g, "");

/** True when the quote appears word for word in the notes. */
export function quoteInNotes(quote: string, notes: string): boolean {
  const q = trimQuote(quote);
  return q.length > 0 && normalizeText(notes).includes(q);
}

const SMALL_NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

/** Numbers written in words that a buyer might say: "an hour and a half", "two", "half". */
export function wordNumbers(text: string): number[] {
  const out: number[] = [];
  const t = text.toLowerCase();
  for (const m of t.matchAll(/\b(a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b(?:\s+\w+)?\s+and\s+a\s+half\b/g)) {
    out.push(SMALL_NUMBERS[m[1]] + 0.5);
  }
  for (const m of t.matchAll(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g)) {
    out.push(SMALL_NUMBERS[m[1]]);
  }
  if (/\bhalf\b/.test(t)) out.push(0.5);
  return out;
}

/** True when the number (as said) is written in the quote, in digits or words. */
export function numberInQuote(n: number, quote: string): boolean {
  const candidates = [...findNumbers(quote).map((t) => t.value), ...wordNumbers(quote)];
  return candidates.some((c) => sameNumber(c, n));
}

/** Words that mean the buyer did not give a real number. */
const VAGUE = /\b(a few|a couple|couple of|several|some|a bunch|a lot|decent|maybe a|lots of|handful)\b/i;

const round = (n: number) => Math.round(n * 1e6) / 1e6;

type Converted = { value: number; derivation?: string } | { error: string };

/** Turns a number as the buyer said it into the unit the engine expects. Pure arithmetic, no AI. */
export function convertStated(spec: KeySpec, row: ExtractedRow): Converted {
  if (row.statedNumber === null) return { error: "No number was given." };
  let value = row.statedNumber;
  const steps: string[] = [];

  if (row.isPercent || (spec.share && value > 1)) {
    if (!spec.share) return { error: "Said as a percentage; enter the amount it works out to." };
    if (value > 100) return { error: `${value}% is not a valid share.` };
    steps.push(`${value}% = ${round(value / 100)}`);
    value = value / 100;
  }

  if (row.eachCount !== null && row.eachCount !== 1) {
    steps.push(`${row.eachCount} × ${value.toLocaleString("en-US")} each`);
    value = value * row.eachCount;
  }

  const p = row.statedPeriod;
  if (spec.period === "week") {
    if (p === "day") {
      steps.push(`${round(value)} per day × ${WORKDAYS_PER_WEEK} workdays`);
      value = value * WORKDAYS_PER_WEEK;
    } else if (p !== "week") {
      return { error: `Said per ${p === "none" ? "(no period)" : p}; enter it per week.` };
    }
  } else if (spec.period === "year") {
    if (p === "month") {
      steps.push(`${round(value).toLocaleString("en-US")} per month × 12`);
      value = value * 12;
    } else if (p === "quarter") {
      steps.push(`${round(value).toLocaleString("en-US")} per quarter × 4`);
      value = value * 4;
    } else if (p === "day" || p === "week") {
      return { error: `Said per ${p}; enter it per year.` };
    }
  } else if (p === "day" || p === "week" || p === "month" || p === "quarter") {
    return { error: `Said per ${p}; enter the total.` };
  }

  value = round(value);
  return { value, derivation: steps.length ? `${steps.join(", then ")} = ${value.toLocaleString("en-US")}` : undefined };
}

/** Checks one AI row against the notes and converts it. Never trusts the AI's word alone. */
export function checkRow(row: ExtractedRow, notes: string): DraftAssumption {
  const spec = SPEC_BY_KEY.get(row.key)!;
  const base = { key: spec.key, label: spec.label, unit: spec.unit, confirmed: false };
  const warnings: string[] = [];
  const missing = (why: string): DraftAssumption => ({
    ...base,
    value: null,
    source: "seller",
    warnings: [why, ...warnings].filter(Boolean),
  });

  if (row.status === "missing" || row.statedNumber === null) return missing(row.note || "Not stated in the notes.");
  if (!quoteInNotes(row.quote, notes)) {
    return missing(`The AI's quote ("${row.quote}") is not in the notes, so its number was dropped.`);
  }
  if (!Number.isFinite(row.statedNumber) || row.statedNumber < 0) return missing("The AI returned an invalid number.");

  const hasDigits = findNumbers(row.quote).length > 0;
  if (!hasDigits && VAGUE.test(row.quote)) {
    return missing(`"${trimQuote(row.quote)}" is too vague to use as a number.`);
  }
  if (!numberInQuote(row.statedNumber, row.quote)) {
    warnings.push(`${row.statedNumber} is not written in the quote. Check it against the notes.`);
  }
  if (row.eachCount !== null && !numberInQuote(row.eachCount, row.quote)) {
    warnings.push(`The count ${row.eachCount} is not written in the quote. Check it.`);
  }

  const converted = convertStated(spec, row);
  if ("error" in converted) {
    return { ...base, value: null, source: "seller", quote: trimQuote(row.quote), warnings: [converted.error, ...warnings] };
  }
  if (row.note) warnings.push(row.note);
  return {
    ...base,
    value: converted.value,
    source: "quote",
    quote: trimQuote(row.quote),
    derivation: converted.derivation,
    warnings,
  };
}

const ENGINE_DEFAULTS: Partial<Record<AssumptionKey, { value: number; citation: string }>> = {
  "time.workingWeeksPerYear": { value: DEFAULTS.workingWeeksPerYear, citation: "Engine default: 52 weeks less vacation and holidays" },
  "time.loadFactor": { value: DEFAULTS.loadFactor, citation: "Engine default: salary + 30% for benefits and overhead" },
  "time.hoursPerYear": { value: DEFAULTS.hoursPerYear, citation: "Engine default: 40 hours × 52 weeks" },
};

export function defaultRow(key: AssumptionKey): DraftAssumption {
  const spec = SPEC_BY_KEY.get(key)!;
  const d = ENGINE_DEFAULTS[key];
  if (!d) return emptyRow(key);
  return { key, label: spec.label, unit: spec.unit, value: d.value, source: "default", citation: d.citation, confirmed: false, warnings: [] };
}

export function emptyRow(key: AssumptionKey, why = "Not stated in the notes."): DraftAssumption {
  const spec = SPEC_BY_KEY.get(key)!;
  return { key, label: spec.label, unit: spec.unit, value: null, source: "seller", confirmed: false, warnings: [why] };
}

/** Rows a driver needs, added as empty rows when the seller turns the driver on. */
export function rowsForDriver(driver: Driver): AssumptionKey[] {
  if (driver === "time") return [...DRIVER_ROWS.time, ...DEFAULT_ROW_KEYS];
  if (driver === "costAvoided") return ["costAvoided.toolsReplaced"];
  return DRIVER_ROWS.revenue;
}

/**
 * Builds the assumptions table from the AI's extraction.
 * Every row starts unconfirmed; missing numbers stay missing.
 */
export function buildDraftTable(extraction: Extraction, notes: string): DraftTable {
  const checked = new Map<AssumptionKey, DraftAssumption>();
  for (const row of extraction.rows) {
    if (!SPEC_BY_KEY.has(row.key)) continue;
    const draft = checkRow(row, notes);
    const prev = checked.get(row.key);
    // Keep the first row that has a usable value.
    if (!prev || (prev.value === null && draft.value !== null)) checked.set(row.key, draft);
  }
  const stated = (k: AssumptionKey) => checked.get(k)?.value != null;

  const drivers = new Set<Driver>(extraction.drivers);
  for (const [k, row] of checked) {
    const d = SPEC_BY_KEY.get(k)!.driver;
    if (d !== "offer" && row.value !== null && !DEFAULT_ROW_KEYS.includes(k)) drivers.add(d);
  }

  const keys = new Set<AssumptionKey>();
  if (drivers.has("time")) [...DRIVER_ROWS.time, ...DEFAULT_ROW_KEYS].forEach((k) => keys.add(k));
  if (drivers.has("revenue")) DRIVER_ROWS.revenue.forEach((k) => keys.add(k));
  if (drivers.has("costAvoided")) {
    const lines = (["costAvoided.toolsReplaced", "costAvoided.hiresAvoided", "costAvoided.contractorSpendCut"] as const).filter(stated);
    (lines.length ? lines : ["costAvoided.toolsReplaced" as const]).forEach((k) => keys.add(k));
  }
  // Pricing is a flat fee or seats × price. Show whichever was quoted; seats if neither.
  const flat = stated("offer.flatAnnualFee");
  const seat = stated("offer.pricePerSeatAnnual") || stated("offer.seats");
  if (flat) keys.add("offer.flatAnnualFee");
  if (seat || !flat) {
    keys.add("offer.pricePerSeatAnnual");
    keys.add("offer.seats");
  }
  keys.add("offer.implementationCost");

  const rows = KEY_SPECS.filter((s) => keys.has(s.key)).map((s) => {
    const row = checked.get(s.key);
    if (row && (row.value !== null || !DEFAULT_ROW_KEYS.includes(s.key))) return row;
    return DEFAULT_ROW_KEYS.includes(s.key) ? defaultRow(s.key) : emptyRow(s.key);
  });

  const unquantifiedClaims = extraction.unquantifiedClaims.filter((c) => quoteInNotes(c.quote, notes));
  const orderedDrivers = (["time", "costAvoided", "revenue"] as Driver[]).filter((d) => drivers.has(d));
  return { drivers: orderedDrivers, rows, unquantifiedClaims };
}
