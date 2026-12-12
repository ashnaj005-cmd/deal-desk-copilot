import { z } from "zod/v4";
import { extractAssumptions } from "@/lib/ai/extract";
import { guard } from "@/lib/ai/guard";
import { errorResponse } from "@/lib/ai/http";

export const maxDuration = 60;

const Body = z.object({ notes: z.string().trim().min(40, "Paste at least a few lines of notes.").max(60_000) });

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  }
  const blocked = guard.check(request);
  if (blocked) return blocked;
  try {
    return Response.json(await extractAssumptions(parsed.data.notes));
  } catch (err) {
    return errorResponse(err);
  }
}
