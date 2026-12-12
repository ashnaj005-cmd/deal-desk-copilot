import { guard } from "@/lib/ai/guard";
import { errorResponse, factsFromRequest } from "@/lib/ai/http";
import { prepareObjections } from "@/lib/ai/objections";

export const maxDuration = 60;

export async function POST(request: Request) {
  const r = await factsFromRequest(request);
  if ("error" in r) return r.error;
  const blocked = guard.check(request);
  if (blocked) return blocked;
  try {
    return Response.json(await prepareObjections(r.facts, r.body.dealName, r.body.brief));
  } catch (err) {
    return errorResponse(err);
  }
}
