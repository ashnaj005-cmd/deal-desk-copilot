import { buildFacts } from "@/lib/ai/facts";
import { AssumptionsBody, errorResponse } from "@/lib/ai/http";
import { writeNarrative } from "@/lib/ai/narrative";
import { AssumptionError, buildBusinessCase, sensitivity, toDealInputs } from "@/lib/roi";

/**
 * The server recomputes the case from the confirmed table rather than trusting
 * numbers from the browser, then builds the fact sheet the AI may use.
 */
export async function POST(request: Request) {
  const parsed = AssumptionsBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid assumptions table." }, { status: 400 });
  const { assumptions, drivers, dealName } = parsed.data;

  let facts;
  try {
    const inputs = toDealInputs(assumptions, drivers);
    facts = buildFacts(assumptions, buildBusinessCase(inputs), sensitivity(inputs));
  } catch (err) {
    const problems = err instanceof AssumptionError ? err.problems : [err instanceof Error ? err.message : "Invalid inputs."];
    return Response.json({ error: "The case is blocked.", problems }, { status: 422 });
  }
  try {
    return Response.json({ ...(await writeNarrative(facts, dealName)), facts });
  } catch (err) {
    return errorResponse(err);
  }
}
