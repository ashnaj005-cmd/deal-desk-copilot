import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod/v4";
import { ASSUMPTION_KEYS } from "./extraction";
import { MissingKeyError } from "./client";

export const AssumptionsBody = z.object({
  dealName: z.string().max(200).default("Untitled deal"),
  drivers: z.array(z.enum(["time", "costAvoided", "revenue"])).min(1),
  assumptions: z
    .array(
      z.object({
        key: z.enum(ASSUMPTION_KEYS),
        label: z.string().max(200),
        value: z.number().nullable(),
        unit: z.string().max(50),
        source: z.enum(["quote", "seller", "benchmark", "default"]),
        quote: z.string().max(2000).optional(),
        citation: z.string().max(500).optional(),
        confirmed: z.boolean(),
      }),
    )
    .max(50),
});

/** Maps failures to a status and a message that is safe to show the seller. */
export function errorResponse(err: unknown): Response {
  if (err instanceof MissingKeyError) return Response.json({ error: err.message }, { status: 500 });
  if (err instanceof Anthropic.AuthenticationError) {
    return Response.json({ error: "The Claude API key was rejected. Check DEAL_DESK_ANTHROPIC_KEY." }, { status: 502 });
  }
  if (err instanceof Anthropic.RateLimitError) {
    return Response.json({ error: "Claude is rate limited right now. Try again in a minute." }, { status: 429 });
  }
  if (err instanceof Anthropic.APIError) {
    return Response.json({ error: `Claude API error (${err.status ?? "network"}). Try again.` }, { status: 502 });
  }
  const message = err instanceof Error ? err.message : "Something went wrong.";
  return Response.json({ error: message }, { status: 500 });
}
