/**
 * Pure post-processing for the AI extraction step. No API calls here, so all of
 * it is unit tested.
 *
 * The model reports what was SAID: the number as stated, its period ("per day"),
 * a count it applies to ("2 hires at $55k each"), and the exact quote. This file
 * does the arithmetic (unit conversion), checks every quote against the notes,
 * and returns unconfirmed rows for the seller.
 */
import { z } from "zod/v4";
import { DEFAULTS } from "../roi/scenarios";
import type { Assumption, AssumptionKey, Driver } from "../roi/assumptions";

export const ASSUMPTION_KEYS = [
  "time.users",
  "time.hoursSavedPerWeek",
  "time.annualSalary",
  "costAvoided.toolsReplaced",
  "costAvoided.hiresAvoided",
  "costAvoided.contractorSpendCut",
  "revenue.extraOpportunitiesPerYear",
  "revenue.winRate",
  "revenue.averageContractValue",
  "offer.pricePerSeatAnnual",
  "offer.seats",
  "offer.flatAnnualFee",
  "offer.implementationCost",
] as const satisfies readonly AssumptionKey[];

export const PERIODS = ["day", "week", "month", "quarter", "year", "one-time", "none"] as const;
export type Period = (typeof PERIODS)[number];

/** What the model returns. Kept flat and fully required for structured outputs. */
export const ExtractionSchema = z.object({
  drivers: z.array(z.enum(["time", "costAvoided", "revenue"])),
  rows: z.array(
    z.object({
      key: z.enum(ASSUMPTION_KEYS),
      label: z.string(),
      stated: z.number().nullable(),
      per: z.enum(PERIODS),
      count: z.number().nullable(),
      percent: z.boolean(),
      quote: z.string().nullable(),
      reasonMissing: z.string().nullable(),
    }),
  ),
  vagueClaims: z.array(z.object({ quote: z.string(), why: z.string() })),
});
export type RawExtraction = z.infer<typeof ExtractionSchema>;
export type RawRow = RawExtraction["rows"][number];

/** Unit and period each engine input expects. */
export const KEY_SPEC: Record<(typeof ASSUMPTION_KEYS)[number], { unit: string; per: Period; label: string }> = {
  "time.users": { unit: "people", per: "none", label: "People affected" },
  "time.hoursSavedPerWeek": { unit: "hours/week", per: "week", label: "Hours saved per person per week" },
  "time.annualSalary": { unit: "USD/year", per: "year", label: "Salary per person" },
  "costAvoided.toolsReplaced": { unit: "USD/year", per: "year", label: "Tools replaced" },
  "costAvoided.hiresAvoided": { unit: "USD/year", per: "year", label: "Hires avoided" },
  "costAvoided.contractorSpendCut": { unit: "USD/year", per: "year", label: "Contractor/agency spend cut" },
  "revenue.extraOpportunitiesPerYear": { unit: "deals/year", per: "year", label: "Extra opportunities per year" },
  "revenue.winRate": { unit: "share", per: "none", label: "Win rate" },
  "revenue.averageContractValue": { unit: "USD", per: "none", label: "Average contract value" },
  "offer.pricePerSeatAnnual": { unit: "USD/seat/year", per: "year", label: "Price per seat" },
  "offer.seats": { unit: "seats", per: "none", label: "Seats" },
  "offer.flatAnnualFee": { unit: "USD/year", per: "year", label: "Annual fee" },
  "offer.implementationCost": { unit: "USD one-time", per: "one-time", label: "Implementation / setup" },
};

const REQUIRED_BY_DRIVER: Record<Driver, AssumptionKey[]> = {
  time: ["time.users", "time.hoursSavedPerWeek", "time.annualSalary"],
  costAvoided: [],
  revenue: ["revenue.extraOpportunitiesPerYear", "revenue.winRate", "revenue.averageContractValue"],
};

/** Occurrences per year, used only to convert between periods. */
const PER_YEAR: Partial<Record<Period, number>> = {
  day: 5 * DEFAULTS.workingWeeksPerYear,
  week: DEFAULTS.workingWeeksPerYear,
  month: 12,
  quarter: 4,
  year: 1,
};

/** Converts a stated amount into the unit the engine expects. Deterministic. */
export function convert(row: Pick<RawRow, "key" | "stated" | "per" | "count" | "percent">): {
  value: number | null;
  conversion?: string;
} {
  if (row.stated === null) return { value: null };
  const steps: string[] = [];
  let v = row.stated;
  if (row.percent) {
    v = v / 100;
    steps.push(`${row.stated}% = ${v}`);
  }
  if (row.count !== null && row.count !== 1) {
    steps.push(`${row.count} × ${v}`);
    v = v * row.count;
  }
  const target = KEY_SPEC[row.key].per;
  const from = PER_YEAR[row.per];
  const to = PER_YEAR[target];
  if (from !== undefined && to !== undefined && from !== to) {
    const factor = from / to;
    steps.push(`per ${row.per} → per ${target} (× ${round(factor)})`);
    v = v * factor;
  }
  v = round(v);
  return steps.length ? { value: v, conversion: steps.join(", ") } : { value: v };
}

const round = (n: number) => Math.round(n * 10_000) / 10_000;

/** Lowercase, straight quotes, collapsed whitespace: for verbatim-quote checks only. */
export function normalize(s: string): string {
  return s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[*_]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function quoteInNotes(quote: string, notes: string): boolean {
  const q = normalize(quote).replace(/[.,;:!?]+$/, "");
  return q.length > 0 && normalize(notes).includes(q);
}

export interface ExtractedAssumption extends Assumption {
  /** How code turned the stated number into the engine unit, if it did. */
  conversion?: string;
  /** Why the value is missing or was rejected. */
  flag?: string;
}

export interface ExtractionResult {
  drivers: Driver[];
  assumptions: ExtractedAssumption[];
  vagueClaims: { quote: string; why: string }[];
}

/**
 * Turns raw model output into the seller's assumptions table.
 * - Every row starts unconfirmed.
 * - A value whose quote is not verbatim in the notes is dropped (set to missing).
 * - Required rows the model skipped are added as missing, so the seller sees the gap.
 */
export function toAssumptionTable(raw: RawExtraction, notes: string): ExtractionResult {
  const drivers = [...new Set(raw.drivers)] as Driver[];
  const seen = new Set<AssumptionKey>();
  const assumptions: ExtractedAssumption[] = [];

  for (const r of raw.rows) {
    if (seen.has(r.key)) continue; // first row per key wins
    seen.add(r.key);
    const spec = KEY_SPEC[r.key];
    const base = { key: r.key, label: r.label || spec.label, unit: spec.unit, confirmed: false };

    if (r.stated === null) {
      assumptions.push({ ...base, value: null, source: "seller", flag: r.reasonMissing ?? "Not stated in the notes." });
      continue;
    }
    if (!r.quote || !quoteInNotes(r.quote, notes)) {
      assumptions.push({
        ...base,
        value: null,
        source: "seller",
        flag: r.quote
          ? `AI quote not found in the notes ("${r.quote}"), so the value was dropped.`
          : "AI gave a value with no quote, so it was dropped.",
      });
      continue;
    }
    const { value, conversion } = convert(r);
    assumptions.push({ ...base, value, source: "quote", quote: r.quote, conversion });
  }

  for (const d of drivers) {
    for (const k of REQUIRED_BY_DRIVER[d]) {
      if (!seen.has(k)) {
        seen.add(k);
        assumptions.push({
          key: k,
          label: KEY_SPEC[k as keyof typeof KEY_SPEC].label,
          unit: KEY_SPEC[k as keyof typeof KEY_SPEC].unit,
          value: null,
          source: "seller",
          confirmed: false,
          flag: "Needed for this driver but not in the notes.",
        });
      }
    }
  }
  if (!seen.has("offer.implementationCost")) {
    assumptions.push({
      key: "offer.implementationCost",
      label: KEY_SPEC["offer.implementationCost"].label,
      unit: KEY_SPEC["offer.implementationCost"].unit,
      value: null,
      source: "seller",
      confirmed: false,
      flag: "Not in the notes. Enter 0 if there is no setup fee.",
    });
  }

  const vagueClaims = raw.vagueClaims.filter((c) => quoteInNotes(c.quote, notes));
  return { drivers, assumptions, vagueClaims };
}
