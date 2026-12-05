import { z } from "zod";
import { describeError } from "@/lib/ai/client";
import { extractAssumptions, MAX_NOTES_CHARS } from "@/lib/ai/extract";

const Body = z.object({ notes: z.string().trim().min(20).max(MAX_NOTES_CHARS) });

/** POST { notes } -> unconfirmed assumptions table. Server-side only: the API key never reaches the browser. */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: `Paste between 20 and ${MAX_NOTES_CHARS.toLocaleString("en-US")} characters of notes.` },
      { status: 400 },
    );
  }
  try {
    const { drivers, rows, unquantifiedClaims } = await extractAssumptions(parsed.data.notes);
    return Response.json({ drivers, rows, unquantifiedClaims });
  } catch (err) {
    const { status, message } = describeError(err);
    if (status >= 500 && status !== 503) console.error("extract failed:", err instanceof Error ? err.name : "unknown");
    return Response.json({ error: message }, { status });
  }
}
