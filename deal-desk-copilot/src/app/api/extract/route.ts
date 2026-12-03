import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { getClient, MissingApiKeyError } from "@/lib/extract/client";
import { extractAssumptions, ExtractionError } from "@/lib/extract/extract";

const MAX_NOTES_CHARS = 50_000;

const RequestSchema = z.object({
  notes: z.string().trim().min(1, "Paste your discovery notes first.").max(MAX_NOTES_CHARS, "Notes are too long."),
  drivers: z
    .array(z.enum(["time", "costAvoided", "revenue"]))
    .min(1, "Pick at least one value driver.")
    .max(3)
    .refine((d) => new Set(d).size === d.length, "Each value driver can be picked once."),
});

const error = (message: string, status: number) => Response.json({ error: message }, { status });

/** POST { notes, drivers } -> { rows, offerFromNotes }. Every row is verified in code. */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("The request body must be JSON.", 400);
  }
  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) return error(parsed.error.issues[0].message, 400);

  try {
    const result = await extractAssumptions(parsed.data, getClient());
    return Response.json(result);
  } catch (e) {
    if (e instanceof MissingApiKeyError) return error(e.message, 500);
    if (e instanceof ExtractionError) return error(e.message, 502);
    if (e instanceof Anthropic.AuthenticationError) return error("The Anthropic API key was rejected.", 500);
    if (e instanceof Anthropic.RateLimitError) return error("Claude is rate limited right now. Try again in a minute.", 429);
    if (e instanceof Anthropic.APIConnectionError) return error("Couldn't reach the Claude API. Try again.", 502);
    if (e instanceof Anthropic.APIError) return error(`The Claude API returned an error (${e.status}).`, 502);
    console.error(e);
    return error("Extraction failed unexpectedly.", 500);
  }
}
