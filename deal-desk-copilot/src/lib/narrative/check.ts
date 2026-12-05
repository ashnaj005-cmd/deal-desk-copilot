import { findNumbers, findNumberWords, sameNumber, type NumberToken } from "../numbers";
import type { TableRow } from "./results-table";

export interface NumberProblem {
  /** The text as written in the narrative. */
  text: string;
  /** Where in the checked text it starts. */
  index: number;
  reason: string;
}

export interface NumberCheck {
  ok: boolean;
  /** Every number found, for display. */
  checked: number;
  problems: NumberProblem[];
}

/**
 * Every number in the narrative must appear in the results table.
 * - Dollar amounts must match a dollar figure in the table.
 * - Percentages must match a percentage in the table.
 * - Other numbers (4.8 months, 12 SDRs, 3 years) must match some number in the table.
 * - Spelled-out quantities ("double", "twelve") are rejected: they dodge the check.
 * Matching is exact after removing formatting, so "$75k" matches "$75,000" but "$1.2M"
 * does not match "$1,234,567". The AI is told to copy figures exactly.
 */
export function checkNarrativeNumbers(narrative: string, table: TableRow[]): NumberCheck {
  const allowed: NumberToken[] = table.flatMap((r) => [...findNumbers(r.display), ...findNumbers(r.label)]);
  const has = (t: NumberToken) =>
    allowed.some((a) => {
      if (!sameNumber(a.value, t.value)) return false;
      if (t.kind === "usd") return a.kind === "usd";
      if (t.kind === "pct") return a.kind === "pct";
      return true;
    });

  const problems: NumberProblem[] = [];
  const tokens = findNumbers(narrative);
  for (const t of tokens) {
    if (!has(t)) {
      const what = t.kind === "usd" ? "dollar figure" : t.kind === "pct" ? "percentage" : "number";
      problems.push({ text: t.text, index: t.index, reason: `This ${what} is not in the results table.` });
    }
  }
  for (const w of findNumberWords(narrative)) {
    problems.push({ text: w.text, index: w.index, reason: "Spelled-out quantity. Use a figure from the table instead." });
  }
  problems.sort((a, b) => a.index - b.index);
  return { ok: problems.length === 0, checked: tokens.length, problems };
}
