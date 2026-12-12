/**
 * Scores an extraction against an answer key. Used by the live eval
 * (scripts/eval-extraction.mts) and unit tested against the keys themselves.
 */
import type { ExtractionResult } from "../src/lib/ai/extraction";
import type { AnswerKey } from "./answer-keys";

export interface Score {
  id: string;
  correct: string[];
  wrong: string[]; // key: got X, expected Y
  missed: string[]; // expected a value, got none
  invented: string[]; // expected missing, got a value
  usedVagueClaim: string[];
  driversOk: boolean;
  pass: boolean;
}

const close = (a: number, b: number) => (b === 0 ? a === 0 : Math.abs(a - b) / Math.abs(b) < 0.01);

export function scoreExtraction(key: AnswerKey, got: ExtractionResult): Score {
  const byKey = new Map(got.assumptions.map((a) => [a.key, a]));
  const s: Score = {
    id: key.id,
    correct: [],
    wrong: [],
    missed: [],
    invented: [],
    usedVagueClaim: [],
    driversOk: false,
    pass: false,
  };

  for (const exp of key.assumptions) {
    const row = byKey.get(exp.key);
    const value = row?.value ?? null;
    if (exp.value === null) {
      if (value === null) s.correct.push(exp.key);
      else s.invented.push(`${exp.key}: got ${value}, should be missing`);
    } else if (value === null) {
      s.missed.push(`${exp.key}: expected ${exp.value}${row?.flag ? ` (${row.flag})` : ""}`);
    } else if (close(value, exp.value)) {
      s.correct.push(exp.key);
    } else {
      s.wrong.push(`${exp.key}: got ${value}, expected ${exp.value}`);
    }
  }
  for (const claim of key.mustNotUse) {
    const lc = claim.toLowerCase();
    // A claim with numbers is "used" only if one of its numbers became the value;
    // a claim without numbers ("double our pipeline") is used if it is the source at all.
    const claimNumbers = (claim.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
    const used = got.assumptions.find((a) => {
      if (a.value === null || !a.quote?.toLowerCase().includes(lc)) return false;
      if (!claimNumbers.length) return true;
      return claimNumbers.some((n) => close(a.value!, n) || close(a.value!, n / 100));
    });
    if (used) s.usedVagueClaim.push(`"${claim}" used for ${used.key}`);
  }
  s.driversOk = key.drivers.every((d) => got.drivers.includes(d));
  s.pass =
    !s.wrong.length && !s.missed.length && !s.invented.length && !s.usedVagueClaim.length && s.driversOk;
  return s;
}
