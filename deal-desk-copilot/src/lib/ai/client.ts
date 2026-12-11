import Anthropic from "@anthropic-ai/sdk";

/** One model for every AI step. */
export const MODEL = "claude-opus-5-5";

/** Server-side fallback on a policy refusal, routed by refusal category. */
export const FALLBACK: { betas: Anthropic.AnthropicBeta[]; fallbacks: "default" } = {
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default",
};

export class MissingKeyError extends Error {
  constructor() {
    super("No Claude API key. Set DEAL_DESK_ANTHROPIC_KEY (or ANTHROPIC_API_KEY) in .env.local.");
    this.name = "MissingKeyError";
  }
}

let cached: Anthropic | undefined;

/**
 * Server-only client. The project key lives in DEAL_DESK_ANTHROPIC_KEY so it never
 * collides with a personal ANTHROPIC_API_KEY; the standard variable is a fallback.
 */
export function getClient(): Anthropic {
  if (cached) return cached;
  const apiKey = process.env.DEAL_DESK_ANTHROPIC_KEY || process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new MissingKeyError();
  cached = new Anthropic({ apiKey });
  return cached;
}
