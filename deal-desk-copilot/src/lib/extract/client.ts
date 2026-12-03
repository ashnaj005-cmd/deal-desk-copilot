import Anthropic from "@anthropic-ai/sdk";
import type { ExtractionClient } from "./extract";

export class MissingApiKeyError extends Error {
  constructor() {
    super("Set ANTHROPIC_API_KEY in .env.local to run extraction (see .env.example).");
    this.name = "MissingApiKeyError";
  }
}

/** The server-side Anthropic client. Kept in its own module so route tests can mock it. */
export function getClient(): ExtractionClient {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) throw new MissingApiKeyError();
  return new Anthropic();
}
