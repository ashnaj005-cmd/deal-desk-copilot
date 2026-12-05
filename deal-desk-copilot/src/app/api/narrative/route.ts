import { z } from "zod";
import { describeError } from "@/lib/ai/client";
import { writeNarrative } from "@/lib/ai/narrative";
import { ALL_KEYS } from "@/lib/extraction/catalog";
import { runCase } from "@/lib/narrative/case";
import { AssumptionError } from "@/lib/roi";

const AssumptionBody = z.object({
  key: z.enum(ALL_KEYS),
  label: z.string().max(200),
  value: z.number().finite().nullable(),
  unit: z.string().max(50),
  source: z.enum(["quote", "seller", "benchmark", "default"]),
  quote: z.string().max(2000).optional(),
  citation: z.string().max(500).optional(),
  confirmed: z.boolean(),
});

const Body = z.object({
  assumptions: z.array(AssumptionBody).min(1).max(40),
  drivers: z.array(z.enum(["time", "costAvoided", "revenue"])).min(1),
});

/**
 * POST { assumptions, drivers } -> CFO narrative + number check.
 * The engine re-runs here from the confirmed rows; toDealInputs() rejects anything unconfirmed.
 */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid assumptions table." }, { status: 400 });
  const { assumptions, drivers } = parsed.data;
  try {
    runCase(assumptions, drivers); // guardrails + engine validation, before any AI call
  } catch (err) {
    const problems = err instanceof AssumptionError ? err.problems : undefined;
    return Response.json({ error: err instanceof Error ? err.message : "Invalid inputs.", problems }, { status: 422 });
  }
  try {
    return Response.json(await writeNarrative(assumptions, drivers));
  } catch (err) {
    const { status, message } = describeError(err);
    if (status >= 500 && status !== 503) console.error("narrative failed:", err instanceof Error ? err.name : "unknown");
    return Response.json({ error: message }, { status });
  }
}
