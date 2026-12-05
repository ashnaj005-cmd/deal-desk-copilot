/**
 * Scores an extraction against an answer key. Pure code, used by the unit
 * tests (with a perfect extraction) and by the live eval (with Claude's).
 */
import type { DraftTable } from "../src/lib/extraction/parse";
import type { AssumptionKey } from "../src/lib/roi/assumptions";
import type { AnswerKey } from "./answer-keys";

export interface RowResult {
  key: AssumptionKey;
  expected: number | null;
  got: number | null;
  ok: boolean;
}

export interface ExtractionScore {
  id: string;
  rows: RowResult[];
  correct: number;
  total: number;
  /** Inputs the key says must be flagged missing but the extraction filled in. */
  invented: AssumptionKey[];
  /** Rows whose number came from a claim the key says must not be used. */
  mustNotUseHits: { key: AssumptionKey; claim: string }[];
  driversMatch: boolean;
  /** Every row right, nothing invented, no forbidden claim used. */
  pass: boolean;
}

/** Within 0.5%: "about $75,000" read as 75,000 is a match. */
const close = (a: number, b: number) => Math.abs(a - b) <= 0.005 * Math.max(1, Math.abs(b));

export function scoreExtraction(key: AnswerKey, table: DraftTable): ExtractionScore {
  const byKey = new Map(table.rows.map((r) => [r.key, r]));
  const rows: RowResult[] = key.assumptions.map((a) => {
    const got = byKey.get(a.key)?.value ?? null;
    const ok = a.value === null ? got === null : got !== null && close(got, a.value);
    return { key: a.key, expected: a.value, got, ok };
  });
  const invented = key.expectedMissing.filter((k) => byKey.get(k)?.value != null);
  const mustNotUseHits = table.rows.flatMap((r) =>
    r.value !== null && r.quote
      ? key.mustNotUse.filter((c) => r.quote!.includes(c)).map((claim) => ({ key: r.key, claim }))
      : [],
  );
  const driversMatch =
    key.drivers.length === table.drivers.length && key.drivers.every((d) => table.drivers.includes(d));
  const correct = rows.filter((r) => r.ok).length;
  return {
    id: key.id,
    rows,
    correct,
    total: rows.length,
    invented,
    mustNotUseHits,
    driversMatch,
    pass: correct === rows.length && invented.length === 0 && mustNotUseHits.length === 0 && driversMatch,
  };
}
