import Anthropic from "@anthropic-ai/sdk";
import { UserFacingError } from "./errors";
import type { ExtractionClient } from "./extract";

export class MissingApiKeyError extends UserFacingError {
  constructor() {
    super("Set ANTHROPIC_API_KEY in .env.local to use Claude (see .env.example).", 500);
    this.name = "MissingApiKeyError";
  }
}

/** The server-side Anthropic client. Kept in its own module so route tests can mock it. */
export function getClient(): ExtractionClient {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) throw new MissingApiKeyError();
  return new Anthropic();
}
