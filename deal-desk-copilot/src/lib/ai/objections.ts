import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod/v4";
import { FALLBACK, getClient, MODEL } from "./client";
import { checkNarrative, contextBlock, type Fact } from "./facts";

export const OBJECTIONS_SYSTEM = `You prepare a B2B seller for the questions the buyer's CFO will ask about a business case.

Write the 4 to 6 objections this specific CFO is most likely to raise, given the inputs, the haircuts, and the stress test on the fact sheet. Favor the weak spots: the inputs payback is most sensitive to, numbers that came from a buyer estimate, anything excluded, and adoption risk.

For each one:
- objection: how the CFO would actually phrase it, one sentence.
- whyTheyAsk: one sentence on the risk behind it.
- response: 2-3 sentences the seller can say. Answer with evidence from the fact sheet, concede what is genuinely uncertain, and offer a concrete next step (e.g. a pilot metric to track, a number to validate with the buyer's team).
- evidence: the exact labels of the fact-sheet lines the response relies on.

Rules:
- Use ONLY numbers that appear on the fact sheet, written the same way (rounding dollars to thousands is fine). Never compute a new number. Describe anything else in words.
- The account brief, if given, is context about the company and people (priorities, who the CFO is, recent events). Use it to make objections specific. Never take a number from it.
- No hype. A CFO should find the responses candid.`;

export const ObjectionsSchema = z.object({
  objections: z.array(
    z.object({
      objection: z.string(),
      whyTheyAsk: z.string(),
      response: z.string(),
      evidence: z.array(z.string()),
    }),
  ),
});
export type Objection = z.infer<typeof ObjectionsSchema>["objections"][number];

export interface CheckedObjection extends Objection {
  check: { ok: boolean; unsupported: string[] };
}

/** Checks every number in each objection and response against the fact sheet. */
export function checkObjections(objections: Objection[], facts: Fact[]): CheckedObjection[] {
  const labels = new Set(facts.map((f) => f.label));
  return objections.map((o) => ({
    ...o,
    evidence: o.evidence.filter((e) => labels.has(e)),
    check: checkNarrative(`${o.objection}\n${o.whyTheyAsk}\n${o.response}`, facts),
  }));
}

export async function prepareObjections(
  facts: Fact[],
  dealName: string,
  brief?: string,
): Promise<{ objections: CheckedObjection[]; dropped: number }> {
  const client = getClient();
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    ...FALLBACK,
    output_config: { effort: "medium", format: betaZodOutputFormat(ObjectionsSchema) },
    system: OBJECTIONS_SYSTEM,
    messages: [{ role: "user", content: `${contextBlock(dealName, facts, brief)}\n\nPrepare the CFO objections.` }],
  });
  if (response.stop_reason === "refusal") throw new Error("Claude declined to prepare objections.");
  if (response.stop_reason === "max_tokens" || !response.parsed_output) {
    throw new Error("Objection prep came back incomplete. Try again.");
  }
  // Objections that fail the number check are dropped rather than shown.
  const checked = checkObjections(response.parsed_output.objections, facts);
  const objections = checked.filter((o) => o.check.ok);
  return { objections, dropped: checked.length - objections.length };
}
