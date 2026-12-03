import { getClient } from "@/lib/extract/client";
import { errorJson, errorResponse, readJson } from "@/lib/extract/http";
import { NarrativeRequestSchema } from "@/lib/extract/requests";
import { writeNarrative } from "@/lib/narrative/narrative";

/**
 * POST { rows, drivers } -> { sections, markdown, attempts }.
 * The engine reruns here from the confirmed rows; no numbers are taken from the browser.
 */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (body === null) return errorJson("The request body must be JSON.", 400);
  const parsed = NarrativeRequestSchema.safeParse(body);
  if (!parsed.success) return errorJson(parsed.error.issues[0].message, 400);

  try {
    return Response.json(await writeNarrative(parsed.data, getClient()));
  } catch (e) {
    return errorResponse(e);
  }
}
