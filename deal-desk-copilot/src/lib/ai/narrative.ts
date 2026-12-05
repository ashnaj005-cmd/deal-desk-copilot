import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { Assumption, Driver } from "../roi";
import { runCase } from "../narrative/case";
import { checkNarrativeNumbers, type NumberCheck } from "../narrative/check";
import { tableAsText, type TableRow } from "../narrative/results-table";
import { NarrativeSchema, narrativeText, type Narrative } from "../narrative/schema";
import { AiOutputError, fallback, getClient, MODEL } from "./client";

const SYSTEM = `You write a one-page business case narrative for a buyer's CFO, from a results table a deterministic ROI engine produced.

The code did all the math. Your job is the words.

Rules:
1. Use only figures that appear in the results table, copied exactly as shown ("$45,250", "4.8 months", "201%"). Never round, add, subtract, divide, compare as a ratio, or derive any new number.
2. Write every number as digits copied from the table. Never spell out quantities ("twelve", "double", "half").
3. Lead with the conservative case. Name the expected and aggressive cases only as upside.
4. If revenue gained is in the table, say it is left out of the conservative case.
5. If the risk check is flagged, say plainly that payback can pass the CFO's limit when one input moves.
6. Do not mention any claim, goal, or figure from the call that is not in the table.
7. Plain, confident prose for a finance reader. No hype, no markdown, no bullet characters. About 250 words in total.
8. Sections, in order: "The problem", "The conservative case", "What could change it", "The ask".`;

async function draft(context: string, feedback?: string): Promise<Narrative> {
  const content = feedback
    ? `${context}\n\nYour last draft used numbers that are not in the results table: ${feedback}. Rewrite it using only figures from the table.`
    : context;
  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    ...fallback(),
    output_config: { effort: "medium", format: betaZodOutputFormat(NarrativeSchema) },
    system: SYSTEM,
    messages: [{ role: "user", content }],
  });
  if (response.stop_reason === "refusal") throw new AiOutputError("Claude declined to write this narrative.");
  if (response.stop_reason === "max_tokens") throw new AiOutputError("The narrative was cut off.");
  if (!response.parsed_output) throw new AiOutputError("Claude's narrative did not match the expected format.");
  return response.parsed_output;
}

export interface NarrativeResult {
  narrative: Narrative;
  check: NumberCheck;
  /** How many drafts it took (1 or 2). */
  attempts: number;
  table: TableRow[];
}

/**
 * Re-runs the engine from the confirmed table (never trusting client-sent results),
 * asks Claude for the narrative, and checks every number against the table.
 * One automatic retry if a number is off; after that the problems are returned
 * so the UI can flag the narrative instead of passing it off as clean.
 */
export async function writeNarrative(
  assumptions: Assumption[],
  drivers: Driver[],
  context: { seller?: string; buyer?: string } = {},
): Promise<NarrativeResult> {
  const { table } = runCase(assumptions, drivers);
  const who = [context.seller && `Seller: ${context.seller}`, context.buyer && `Buyer: ${context.buyer}`]
    .filter(Boolean)
    .join("\n");
  const prompt = `${who ? `${who}\n\n` : ""}<results_table>\n${tableAsText(table)}\n</results_table>`;

  let narrative = await draft(prompt);
  let check = checkNarrativeNumbers(narrativeText(narrative), table);
  let attempts = 1;
  if (!check.ok) {
    const bad = [...new Set(check.problems.map((p) => `"${p.text}"`))].join(", ");
    narrative = await draft(prompt, bad);
    check = checkNarrativeNumbers(narrativeText(narrative), table);
    attempts = 2;
  }
  return { narrative, check, attempts, table };
}
