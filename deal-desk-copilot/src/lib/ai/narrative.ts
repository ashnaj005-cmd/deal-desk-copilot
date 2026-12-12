import type Anthropic from "@anthropic-ai/sdk";
import { FALLBACK, getClient, MODEL } from "./client";
import { checkNarrative, contextBlock, type Fact } from "./facts";

export const NARRATIVE_SYSTEM = `You write the one-page narrative of a B2B business case that a seller will send to the buyer's CFO.

Rules:
- Use ONLY numbers that appear in the fact sheet, written the same way (you may round a dollar figure to thousands, e.g. $154,170 -> $154K). Do not add, subtract, multiply, average, or derive any new number. If you want a number that is not on the sheet, describe it in words instead.
- Lead with the conservative case. It is the headline; the expected and aggressive cases are upside.
- Every claim must trace to an input on the sheet. Attribute buyer figures to the buyer ("your team estimated...").
- Say plainly what is excluded or uncertain (revenue is excluded from the conservative case; the sensitivity verdict).
- CFO tone: direct, specific, no hype, no exclamation marks, no "game-changer" language.
- The account brief, if given, is context about the company (priorities, recent events, who the CFO is). Use it to tie the value to what this company cares about. Never take a number from it.

Format (Markdown, 180-260 words):
**Headline** — one sentence with conservative payback and 3-year ROI.
### Where the value comes from
2-4 bullets.
### What we assumed
2-3 bullets on the haircuts and sources.
### Risk check
1-2 sentences from the sensitivity verdict.
### Cost of waiting
One sentence.`;

export interface NarrativeResult {
  narrative: string;
  check: { ok: boolean; unsupported: string[] };
  attempts: number;
}

function textOf(content: Anthropic.Beta.BetaContentBlock[]): string {
  return content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
}

/**
 * Writes the narrative, then checks every number against the fact sheet.
 * One retry with the offending numbers named; if it still fails, the
 * narrative comes back with the check attached so the UI can block it.
 */
export async function writeNarrative(facts: Fact[], dealName: string, brief?: string): Promise<NarrativeResult> {
  const client = getClient();
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: "user",
      content: `${contextBlock(dealName, facts, brief)}\n\nWrite the CFO narrative.`,
    },
  ];

  let narrative = "";
  let check = { ok: false, unsupported: [] as string[] };
  for (let attempt = 1; attempt <= 2; attempt++) {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      ...FALLBACK,
      output_config: { effort: "medium" },
      system: NARRATIVE_SYSTEM,
      messages,
    });
    if (response.stop_reason === "refusal") throw new Error("Claude declined to write this narrative.");
    narrative = textOf(response.content);
    check = checkNarrative(narrative, facts);
    if (check.ok) return { narrative, check, attempts: attempt };

    messages.push(
      { role: "assistant", content: response.content },
      {
        role: "user",
        content: `These numbers are not on the fact sheet: ${check.unsupported.join(", ")}. Rewrite the narrative using only numbers from the sheet; describe anything else in words.`,
      },
    );
  }
  return { narrative, check, attempts: 2 };
}
