import { getClient } from "@/lib/extract/client";
import { extractAssumptions } from "@/lib/extract/extract";
import { errorJson, errorResponse, readJson } from "@/lib/extract/http";
import { ExtractRequestSchema } from "@/lib/extract/requests";

/** POST { notes, drivers } -> { rows, offerFromNotes }. Every row is verified in code. */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (body === null) return errorJson("The request body must be JSON.", 400);
  const parsed = ExtractRequestSchema.safeParse(body);
  if (!parsed.success) return errorJson(parsed.error.issues[0].message, 400);

  try {
    return Response.json(await extractAssumptions(parsed.data, getClient()));
  } catch (e) {
    return errorResponse(e);
  }
}
