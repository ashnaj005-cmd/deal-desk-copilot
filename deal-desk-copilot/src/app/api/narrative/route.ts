import { errorResponse, factsFromRequest } from "@/lib/ai/http";
import { writeNarrative } from "@/lib/ai/narrative";

export async function POST(request: Request) {
  const r = await factsFromRequest(request);
  if ("error" in r) return r.error;
  try {
    return Response.json({ ...(await writeNarrative(r.facts, r.body.dealName, r.body.brief)), facts: r.facts });
  } catch (err) {
    return errorResponse(err);
  }
}
