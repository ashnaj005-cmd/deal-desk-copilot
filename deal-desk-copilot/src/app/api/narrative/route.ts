import { guard } from "@/lib/ai/guard";
import { errorResponse, factsFromRequest } from "@/lib/ai/http";
import { writeNarrative } from "@/lib/ai/narrative";

/** The narrative can take two Claude calls (one retry). */
export const maxDuration = 60;

export async function POST(request: Request) {
  const r = await factsFromRequest(request);
  if ("error" in r) return r.error;
  const blocked = guard.check(request);
  if (blocked) return blocked;
  try {
    return Response.json({ ...(await writeNarrative(r.facts, r.body.dealName, r.body.brief)), facts: r.facts });
  } catch (err) {
    return errorResponse(err);
  }
}
