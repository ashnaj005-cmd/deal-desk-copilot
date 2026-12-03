import type { TokenMap } from "./tokens";

/** What the model returns: prose with {{placeholders}} instead of numbers. */
export interface DraftSection {
  heading: string;
  body: string;
}

export type Part = { text: string } | { token: string; value: string; meaning: string; quote?: string };

export interface RenderedNarrative {
  sections: { heading: string; parts: Part[] }[];
  markdown: string;
}

const PLACEHOLDER = /\{\{\s*([\w.]+)\s*\}\}/g;

/**
 * Number words the AI could use to slip in a figure code didn't compute.
 * "one" is left out because it is everywhere in normal prose ("one-page", "no one").
 */
const NUMBER_WORDS =
  /\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds?|thousands?|millions?|billions?|half|halves|double[ds]?|triple[ds]?|twice|dozens?|percent)\b/i;

const short = (s: string) => (s.length > 60 ? `${s.slice(0, 57)}…` : s);

/** Problems with a draft, in words the model can act on. Empty = safe to render. */
export function checkNarrative(sections: DraftSection[], tokens: TokenMap): string[] {
  const problems: string[] = [];
  if (sections.length === 0) problems.push("The narrative has no sections.");

  sections.forEach((s, i) => {
    const where = `Section ${i + 1} ("${short(s.heading)}")`;
    if (!s.body.trim()) problems.push(`${where} is empty.`);
    for (const [field, text] of [
      ["heading", s.heading],
      ["body", s.body],
    ] as const) {
      for (const m of text.matchAll(PLACEHOLDER)) {
        if (!Object.hasOwn(tokens, m[1])) problems.push(`${where} ${field} uses {{${m[1]}}}, which is not an allowed placeholder.`);
      }
      const bare = text.replace(PLACEHOLDER, " ");
      if (bare.includes("{{") || bare.includes("}}")) problems.push(`${where} ${field} has a malformed placeholder.`);
      const digit = /[^\s]*\d[^\s]*/.exec(bare);
      if (digit) problems.push(`${where} ${field} writes "${digit[0].replace(/[.,;:!?)"'\]]+$/, "")}" directly. Use a placeholder for every number.`);
      const word = NUMBER_WORDS.exec(bare);
      if (word) problems.push(`${where} ${field} uses the number word "${word[0]}". Use a placeholder or rephrase without it.`);
    }
  });
  return problems;
}

function toParts(text: string, tokens: TokenMap): Part[] {
  const parts: Part[] = [];
  let last = 0;
  for (const m of text.matchAll(PLACEHOLDER)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    const t = tokens[m[1]];
    parts.push({ token: m[1], value: t.value, meaning: t.meaning, ...(t.quote ? { quote: t.quote } : {}) });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

const flatten = (parts: Part[]) => parts.map((p) => ("text" in p ? p.text : p.value)).join("");

/** Fills placeholders with code-computed values. Call only after checkNarrative() returns []. */
export function renderNarrative(sections: DraftSection[], tokens: TokenMap): RenderedNarrative {
  const rendered = sections.map((s) => ({ heading: flatten(toParts(s.heading.trim(), tokens)), parts: toParts(s.body.trim(), tokens) }));
  const markdown = rendered.map((s) => `## ${s.heading}\n\n${flatten(s.parts)}`).join("\n\n") + "\n";
  return { sections: rendered, markdown };
}
