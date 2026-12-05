import Anthropic from "@anthropic-ai/sdk";

/**
 * Server-only Claude client. Route handlers import this; the browser never does.
 * The key comes from ANTHROPIC_API_KEY and is never logged or returned.
 */
if (typeof window !== "undefined") {
  throw new Error("The Claude client must only run on the server.");
}

export const MODEL = "claude-opus-5-5";

/** On a safety decline, the API re-runs the request on a fallback model it picks. */
export const fallback = (): { betas: Anthropic.Beta.AnthropicBeta[]; fallbacks: "default" } => ({
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default",
});

let client: Anthropic | null = null;

export class MissingKeyError extends Error {
  constructor() {
    super("ANTHROPIC_API_KEY is not set. Add it to .env.local (see .env.example) and restart the server.");
    this.name = "MissingKeyError";
  }
}

export function getClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) throw new MissingKeyError();
  client ??= new Anthropic();
  return client;
}

export class AiOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiOutputError";
  }
}

/** Turns SDK and app errors into a status and a message that is safe to show. */
export function describeError(err: unknown): { status: number; message: string } {
  if (err instanceof MissingKeyError) return { status: 503, message: err.message };
  if (err instanceof AiOutputError) return { status: 502, message: err.message };
  if (err instanceof Anthropic.AuthenticationError) {
    return { status: 503, message: "The Claude API rejected the API key. Check ANTHROPIC_API_KEY." };
  }
  if (err instanceof Anthropic.RateLimitError) {
    return { status: 429, message: "Claude is rate limited right now. Try again in a minute." };
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return { status: 502, message: "Could not reach the Claude API." };
  }
  if (err instanceof Anthropic.APIError) {
    return { status: 502, message: `Claude API error (${err.status ?? "unknown"}).` };
  }
  return { status: 500, message: "Something went wrong." };
}
