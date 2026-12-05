import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { KEY_SPECS } from "../extraction/catalog";
import { buildDraftTable, type DraftTable } from "../extraction/parse";
import { ExtractionSchema, type Extraction } from "../extraction/schema";
import { AiOutputError, fallback, getClient, MODEL } from "./client";

export const MAX_NOTES_CHARS = 60_000;

const FIELD_LIST = KEY_SPECS.map((s) => `- ${s.key} (${s.unit}): ${s.hint}`).join("\n");

const SYSTEM = `You extract numbers from B2B sales discovery notes for a business case a buyer's CFO will check.

Your job is words, not math. You find what the buyer said and quote it. Code does every calculation.

Fields you can fill:
${FIELD_LIST}

Rules:
1. Return one row for every field above.
2. statedNumber is the number exactly as said. Never convert, multiply, add, or annualize. "An hour and a half a day" is statedNumber 1.5 with statedPeriod "day". "2 hires at $55,000 each" is statedNumber 55000 with eachCount 2. "40%" is statedNumber 40 with isPercent true.
3. quote must be copied character for character from the notes (a sentence or clause that contains the number). Do not paraphrase, fix typos, or join separate sentences.
4. If the notes give no specific number for a field, or only a vague one ("a few hours", "a couple more deals", "a decent-sized team", "could double our pipeline"), set status "missing", statedNumber null, quote "". Never guess, estimate, or fill in a typical value.
5. For time saved, use the hours the buyer expects to get back, not the hours spent today.
6. When the seller proposes a number and the buyer agrees ("So $12,000 a year?" / "Yes, $12,000 is fair."), quote the buyer's agreement if it contains the number, otherwise the seller's line.
7. When the buyer gives a total and then a smaller share they expect to cut, use the share they expect to cut.
8. Only fill working weeks, load factor, or paid hours if the buyer states them.
9. List the value drivers the buyer actually discussed: "time" (people's time), "costAvoided" (tools, hires, contractors they would stop paying for), "revenue" (more or saved deals).
10. List vague, aspirational, or unrelated claims that must not become numbers in the case under unquantifiedClaims, with an exact quote. Include goals and metrics that are not inputs to the fields above.`;

/** Asks Claude for the extraction. Throws on refusal, truncation, or unparseable output. */
export async function requestExtraction(notes: string): Promise<Extraction> {
  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    ...fallback(),
    output_config: { effort: "medium", format: betaZodOutputFormat(ExtractionSchema) },
    system: SYSTEM,
    messages: [{ role: "user", content: `<notes>\n${notes}\n</notes>` }],
  });
  if (response.stop_reason === "refusal") throw new AiOutputError("Claude declined to read these notes.");
  if (response.stop_reason === "max_tokens") throw new AiOutputError("The extraction was cut off. Try shorter notes.");
  if (!response.parsed_output) throw new AiOutputError("Claude's extraction did not match the expected format.");
  return response.parsed_output;
}

/** Notes in, an unconfirmed assumptions table out, with every quote checked against the notes. */
export async function extractAssumptions(notes: string): Promise<DraftTable & { raw: Extraction }> {
  const raw = await requestExtraction(notes);
  return { ...buildDraftTable(raw, notes), raw };
}
