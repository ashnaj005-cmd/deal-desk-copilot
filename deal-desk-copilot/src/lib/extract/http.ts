import Anthropic from "@anthropic-ai/sdk";
import { UserFacingError } from "./errors";

export const errorJson = (message: string, status: number) => Response.json({ error: message }, { status });

/** Maps any error from a Claude-backed route to a response the UI can show. */
export function errorResponse(e: unknown): Response {
  if (e instanceof UserFacingError) return errorJson(e.message, e.status);
  if (e instanceof Anthropic.AuthenticationError) return errorJson("The Anthropic API key was rejected.", 500);
  if (e instanceof Anthropic.RateLimitError) return errorJson("Claude is rate limited right now. Try again in a minute.", 429);
  if (e instanceof Anthropic.APIConnectionError) return errorJson("Couldn't reach the Claude API. Try again.", 502);
  if (e instanceof Anthropic.APIError) return errorJson(`The Claude API returned an error (${e.status}).`, 502);
  console.error(e);
  return errorJson("Something went wrong on the server.", 500);
}

/** Reads a JSON body, or returns null if it isn't JSON. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
