/**
 * Live eval: runs the real model on all five transcripts and scores it against
 * the answer keys. Not part of `npm test`. Run with `npm run eval:live`.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { extractAssumptions } from "../src/lib/extract/extract";
import { scoreExtraction } from "../src/lib/extract/score";
import { writeNarrative } from "../src/lib/narrative/narrative";
import { ANSWER_KEYS } from "./answer-keys";

try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local; rely on the environment.
}
const hasKey = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

const transcript = (file: string) =>
  readFileSync(fileURLToPath(new URL(`./transcripts/${file}`, import.meta.url)), "utf8");

describe.skipIf(!hasKey)("live extraction eval", () => {
  const client = new Anthropic();

  it.concurrent.each(ANSWER_KEYS)("$id", async (key) => {
    const notes = transcript(key.transcript);
    const result = await extractAssumptions({ notes, drivers: key.drivers }, client);
    const report = scoreExtraction(result, key, notes);
    const failed = report.checks.filter((c) => !c.pass);
    console.log(
      `${key.id}: values ${report.valuesMatched}/${report.valuesTotal}, ` +
        `${report.checks.length - failed.length}/${report.checks.length} checks passed` +
        failed.map((c) => `\n  FAIL ${c.name}${c.detail ? ` (${c.detail})` : ""}`).join(""),
    );
    expect(failed).toEqual([]);
  });

  it("writes a CFO narrative for the finance deal that passes the numbers check", async () => {
    const key = ANSWER_KEYS.find((k) => k.id === "finance-close")!;
    const out = await writeNarrative({ rows: key.assumptions, drivers: key.drivers }, client);
    console.log(`narrative (attempts: ${out.attempts}):\n${out.markdown}`);
    expect(out.sections.length).toBeGreaterThan(0);
  });
});
