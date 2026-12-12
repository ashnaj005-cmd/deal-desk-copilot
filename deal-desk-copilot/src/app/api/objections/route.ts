import { errorResponse, factsFromRequest } from "@/lib/ai/http";
import { prepareObjections } from "@/lib/ai/objections";

export async function POST(request: Request) {
  const r = await factsFromRequest(request);
  if ("error" in r) return r.error;
  try {
    return Response.json(await prepareObjections(r.facts, r.body.dealName, r.body.brief));
  } catch (err) {
    return errorResponse(err);
  }
}
