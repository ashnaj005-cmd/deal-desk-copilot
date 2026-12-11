import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { FALLBACK, getClient, MODEL } from "./client";
import { ExtractionSchema, KEY_SPEC, toAssumptionTable, type ExtractionResult } from "./extraction";

const keyGuide = Object.entries(KEY_SPEC)
  .map(([k, s]) => `- ${k}: ${s.label} (engine unit: ${s.unit})`)
  .join("\n");

/** Frozen so it caches across calls. Nothing volatile goes in here. */
export const EXTRACTION_SYSTEM = `You extract business-case inputs from a B2B sales discovery call for a deal desk tool. A seller will review every value you return, and a CFO will read the result, so precision matters more than coverage.

Your job is to report what the buyer or seller literally SAID. You never calculate, convert, estimate, or fill gaps. Code does all math.

Inputs you can extract (use these exact keys):
${keyGuide}

For each input you report:
- stated: the number exactly as spoken (e.g. "an hour and a half a day" -> 1.5; "$18,000" -> 18000; "30%" -> 30). Write out spoken numbers as digits.
- per: the period the speaker attached to it ("a day" -> day, "a year" -> year, "per quarter" -> quarter, a one-time fee -> one-time). Use none for counts, rates, and contract values.
- count: when the amount applies to several items ("2 more agents at about $55,000 each"), the number of items (2); otherwise null.
- percent: true if stated is a percentage.
- quote: the exact clause from the notes that contains the number, long enough that a CFO reading it alone knows what it refers to (e.g. "Our average contract value is about $40,000", not "$40,000"), and no longer: stop before any "and" that starts a separate point. Copy it character for character, without the speaker name. Do not stitch sentences together or paraphrase.
- label: a short, plain-English name specific to this deal (e.g. "SDRs", "ERP reconciliation add-on").

When a number is not stated precisely, return the row with stated: null, quote: null, and reasonMissing explaining what the seller should go ask. Vague language is NOT a number: "a few hours", "a decent-sized team", "a couple more deals", "double our pipeline" must all be null. If a later line in the call corrects or agrees on a figure, use the final agreed figure.

Only include a cost-avoided row if the buyer says the spend would actually stop or the hire would actually be avoided. Hours saved per week is what the buyer agrees the tool saves, not how long the task takes today.

drivers: which value drivers the call supports: time (hours saved), costAvoided (tools, hires, contractor or agency spend that stops), revenue (more deals won). Include a driver when the buyer ties this product to it, even if its numbers are vague or missing, so the seller sees the gap (e.g. "we lose deals because we spot risk too late" supports revenue). Do not include a driver for background context the buyer never connects to the product (e.g. "leadership asks why pipeline is flat" on a time-savings call is not revenue).

vagueClaims: buyer claims about impact that must NOT become numbers in the case (e.g. "this could double our pipeline"), each with an exact quote and one short sentence on why it can't be used.

Always include the offer: seat price and seat count, or a flat annual fee, plus the one-time implementation or setup fee.`;

export async function extractAssumptions(notes: string): Promise<ExtractionResult> {
  const client = getClient();
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    ...FALLBACK,
    output_config: { effort: "high", format: betaZodOutputFormat(ExtractionSchema) },
    system: [{ type: "text", text: EXTRACTION_SYSTEM, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: `<discovery_notes>\n${notes}\n</discovery_notes>` }],
  });

  if (response.stop_reason === "refusal") {
    throw new Error("Claude declined to process these notes.");
  }
  if (response.stop_reason === "max_tokens" || !response.parsed_output) {
    throw new Error("The extraction came back incomplete. Try again.");
  }
  return toAssumptionTable(response.parsed_output, notes);
}
