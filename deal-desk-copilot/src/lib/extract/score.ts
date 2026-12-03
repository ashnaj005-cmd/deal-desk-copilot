import type { AnswerKey } from "../../../fixtures/answer-keys";
import type { VerifiedExtraction } from "./verify";
import { quoteInNotes } from "./verify";

export interface Check {
  name: string;
  pass: boolean;
  detail?: string;
}

export interface ScoreReport {
  id: string;
  checks: Check[];
  passed: boolean;
  /** Answer-key values the extraction matched, out of those with a value. */
  valuesMatched: number;
  valuesTotal: number;
}

const VALUE_TOLERANCE = 0.005; // 0.5%

/**
 * Scores an extraction against an answer key:
 * - each stated value matches (within 0.5%)
 * - every quote in the output appears verbatim in the notes
 * - each expected-missing input is flagged missing (value null)
 * - no "must not use" claim was turned into a number
 */
export function scoreExtraction(result: VerifiedExtraction, key: AnswerKey, notes: string): ScoreReport {
  const all = [...result.rows, ...result.offerFromNotes];
  const byKey = new Map(all.map((r) => [r.key, r]));
  const checks: Check[] = [];

  const stated = key.assumptions.filter((a) => a.value !== null);
  let matched = 0;
  for (const a of stated) {
    const got = byKey.get(a.key)?.value ?? null;
    const ok = got !== null && Math.abs(got - a.value!) <= VALUE_TOLERANCE * Math.abs(a.value!);
    if (ok) matched++;
    checks.push({ name: `value ${a.key}`, pass: ok, detail: `expected ${a.value}, got ${got}` });
  }

  for (const r of all) {
    if (r.quote) checks.push({ name: `quote ${r.key} is verbatim`, pass: quoteInNotes(r.quote, notes), detail: r.quote });
  }

  for (const k of key.expectedMissing) {
    const got = byKey.get(k);
    checks.push({
      name: `missing ${k} is flagged`,
      pass: got !== undefined && got.value === null,
      detail: got ? `value ${got.value}` : "no row",
    });
  }

  for (const claim of key.mustNotUse) {
    const used = all.find((r) => r.value !== null && r.quote?.includes(claim));
    checks.push({ name: `"${claim}" not used`, pass: !used, detail: used ? `became ${used.key}` : undefined });
  }

  return {
    id: key.id,
    checks,
    passed: checks.every((c) => c.pass),
    valuesMatched: matched,
    valuesTotal: stated.length,
  };
}
