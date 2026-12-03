/**
 * A tiny arithmetic evaluator plus a grounding check.
 *
 * The AI may write a formula to turn numbers in a quote into the unit we need
 * ("an hour and a half a day" -> "1.5 * 5" hours/week). Code, not the AI, does
 * the arithmetic, and every number in the formula must be traceable to the
 * quote or be one of a few calendar constants.
 */

/** Calendar/percent constants a formula may use without a quote. */
export const ALLOWED_CONSTANTS = [5, 12, 52, 100] as const;

export interface Evaluated {
  value: number;
  operands: number[];
}

type Token = { t: "num"; v: number } | { t: "op"; v: "+" | "-" | "*" | "/" } | { t: "(" } | { t: ")" };

function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === " ") {
      i++;
    } else if (/[0-9.]/.test(c)) {
      const m = /^\d+(\.\d+)?|^\.\d+/.exec(src.slice(i));
      if (!m) throw new Error(`Bad number at "${src.slice(i)}"`);
      tokens.push({ t: "num", v: Number(m[0]) });
      i += m[0].length;
    } else if (c === "+" || c === "-" || c === "*" || c === "/") {
      tokens.push({ t: "op", v: c });
      i++;
    } else if (c === "(" || c === ")") {
      tokens.push({ t: c });
      i++;
    } else {
      throw new Error(`Unexpected "${c}" in formula`);
    }
  }
  return tokens;
}

/** Evaluates numbers, + - * /, and parentheses. Throws on anything else. */
export function evaluate(formula: string): Evaluated {
  if (formula.length > 100) throw new Error("Formula is too long");
  const tokens = tokenize(formula);
  const operands: number[] = [];
  let pos = 0;

  const peek = () => tokens[pos];
  const expr = (): number => {
    let v = term();
    for (let tk = peek(); tk?.t === "op" && (tk.v === "+" || tk.v === "-"); tk = peek()) {
      pos++;
      v = tk.v === "+" ? v + term() : v - term();
    }
    return v;
  };
  const term = (): number => {
    let v = factor();
    for (let tk = peek(); tk?.t === "op" && (tk.v === "*" || tk.v === "/"); tk = peek()) {
      pos++;
      const r = factor();
      if (tk.v === "/" && r === 0) throw new Error("Division by zero");
      v = tk.v === "*" ? v * r : v / r;
    }
    return v;
  };
  const factor = (): number => {
    const tk = tokens[pos++];
    if (!tk) throw new Error("Formula ended early");
    if (tk.t === "num") {
      operands.push(tk.v);
      return tk.v;
    }
    if (tk.t === "(") {
      const v = expr();
      if (tokens[pos++]?.t !== ")") throw new Error("Missing )");
      return v;
    }
    throw new Error("Expected a number");
  };

  const value = expr();
  if (pos !== tokens.length) throw new Error("Unexpected trailing input");
  if (!Number.isFinite(value)) throw new Error("Formula is not finite");
  return { value, operands };
}

const WORD_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

/**
 * Every number a quote states, as digits or as a small set of exact number
 * words. Deliberately excludes vague words ("a few", "a couple", "double").
 * Percentages also yield their share (40% -> 40 and 0.4).
 */
export function numbersInQuote(quote: string): number[] {
  const out: number[] = [];
  const text = quote.toLowerCase();

  for (const m of text.matchAll(/\$?(\d[\d,]*(?:\.\d+)?)\s*(%|k\b)?/g)) {
    const n = Number(m[1].replace(/,/g, ""));
    if (!Number.isFinite(n)) continue;
    if (m[2] === "%") out.push(n, n / 100);
    else if (m[2] === "k") out.push(n * 1000);
    else out.push(n);
  }
  for (const m of text.matchAll(/\b(an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b(?:\s+\w+)?\s+and a half\b/g)) {
    out.push((m[1] === "a" || m[1] === "an" ? 1 : WORD_NUMBERS[m[1]]) + 0.5);
  }
  for (const m of text.matchAll(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g)) {
    out.push(WORD_NUMBERS[m[1]]);
  }
  if (/\bhalf\b/.test(text)) out.push(0.5);
  return out;
}

const close = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

/**
 * Explains why a formula isn't grounded in its quote, or returns null if it is.
 * Grounded = every operand is in the quote or an allowed constant, and at
 * least one operand comes from the quote.
 */
export function groundingProblem(operands: number[], quote: string): string | null {
  const stated = numbersInQuote(quote);
  const fromQuote = (n: number) => stated.some((s) => close(s, n));
  const constant = (n: number) => (ALLOWED_CONSTANTS as readonly number[]).includes(n);

  const stray = operands.filter((n) => !fromQuote(n) && !constant(n));
  if (stray.length) return `uses ${stray.join(", ")}, which the quote doesn't state`;
  if (!operands.some(fromQuote)) return "uses no number from the quote";
  return null;
}

export { close as nearlyEqual };
