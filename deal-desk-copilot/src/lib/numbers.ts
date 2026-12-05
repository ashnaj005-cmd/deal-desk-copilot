/**
 * Finds numbers written in prose ("$75,000", "4.8 months", "201%", "$24k").
 * Shared by the extraction quote check and the narrative number check.
 */
export type NumberKind = "usd" | "pct" | "plain";

export interface NumberToken {
  /** The text as written, e.g. "$1,200" or "55%". */
  text: string;
  value: number;
  kind: NumberKind;
  index: number;
}

const NUMBER_RE =
  /(\$\s?)?(?<![\w.])(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(?:\s?(%|percent\b|k\b|K\b|M\b|million\b|thousand\b|billion\b|bn\b))?/g;

const SCALE: Record<string, number> = {
  k: 1e3,
  K: 1e3,
  thousand: 1e3,
  M: 1e6,
  million: 1e6,
  bn: 1e9,
  billion: 1e9,
};

export function findNumbers(text: string): NumberToken[] {
  const out: NumberToken[] = [];
  for (const m of text.matchAll(NUMBER_RE)) {
    const [whole, dollar, intPart, frac, suffix] = m;
    let value = Number(intPart.replace(/,/g, "") + (frac ?? ""));
    if (!Number.isFinite(value)) continue;
    let kind: NumberKind = dollar ? "usd" : "plain";
    if (suffix === "%" || suffix === "percent") kind = "pct";
    else if (suffix) value *= SCALE[suffix];
    out.push({ text: whole.trim(), value, kind, index: m.index ?? 0 });
  }
  return out;
}

/** Spelled-out quantities that would slip past a digits-only check. */
const NUMBER_WORDS = [
  "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen",
  "eighteen", "nineteen", "twenty", "thirty", "forty", "fifty", "sixty",
  "seventy", "eighty", "ninety", "hundred", "thousand", "million", "billion",
  "half", "double", "doubles", "doubled", "doubling", "triple", "tripled",
  "twice", "quadruple", "dozen", "dozens",
];
const WORD_RE = new RegExp(`\\b(${NUMBER_WORDS.join("|")})\\b`, "gi");

export function findNumberWords(text: string): { text: string; index: number }[] {
  return [...text.matchAll(WORD_RE)].map((m) => ({ text: m[0], index: m.index ?? 0 }));
}

/** Equal after rounding away floating-point noise. */
export const sameNumber = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
