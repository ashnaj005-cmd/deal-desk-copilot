/**
 * Live eval: runs the real model on all five transcripts and scores it against
 * the answer keys. Not part of `npm test`. Run with `npm run eval:live`.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { EXTRACTION_MODEL, extractAssumptions, type ExtractionClient } from "../src/lib/extract/extract";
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

/** One raw model response, as the API returned it, before any verification. */
interface RecordedCall {
  served_model: string;
  stop_reason: string | null;
  raw_text: string;
  usage: unknown;
}

/** Wraps the client so every response's raw output is kept for fixtures/recorded/. */
function recording(client: ExtractionClient): { client: ExtractionClient; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  const parse = (async (...args: Parameters<ExtractionClient["beta"]["messages"]["parse"]>) => {
    const response = await client.beta.messages.parse(...args);
    calls.push({
      served_model: response.model,
      stop_reason: response.stop_reason,
      raw_text: response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""),
      usage: response.usage,
    });
    return response;
  }) as ExtractionClient["beta"]["messages"]["parse"];
  return { client: { beta: { messages: { parse } } } as unknown as ExtractionClient, calls };
}

/** Saves a passing run's raw outputs. Only called after every check has passed. */
function saveRecording(name: string, kind: "extraction" | "narrative", calls: RecordedCall[], extra: object) {
  const dir = fileURLToPath(new URL("./recorded/", import.meta.url));
  mkdirSync(dir, { recursive: true });
  const body = { deal: name, kind, recorded_at: new Date().toISOString(), requested_model: EXTRACTION_MODEL, calls, ...extra };
  writeFileSync(`${dir}${name}${kind === "narrative" ? ".narrative" : ""}.json`, JSON.stringify(body, null, 2) + "\n");
}

describe.skipIf(!hasKey)("live extraction eval", () => {
  const client = new Anthropic();

  it.concurrent.each(ANSWER_KEYS)("$id", async (key) => {
    const notes = transcript(key.transcript);
    const rec = recording(client);
    const result = await extractAssumptions({ notes, drivers: key.drivers }, rec.client);
    const report = scoreExtraction(result, key, notes);
    const failed = report.checks.filter((c) => !c.pass);
    console.log(
      `${key.id}: values ${report.valuesMatched}/${report.valuesTotal}, ` +
        `${report.checks.length - failed.length}/${report.checks.length} checks passed` +
        report.checks.map((c) => `\n  ${c.pass ? "PASS" : "FAIL"} ${c.name}${c.detail ? ` (${c.detail})` : ""}`).join(""),
    );
    expect(failed).toEqual([]);
    saveRecording(key.id, "extraction", rec.calls, {
      transcript: key.transcript,
      score: { valuesMatched: report.valuesMatched, valuesTotal: report.valuesTotal, checks: report.checks },
    });
  });

  it("writes a CFO narrative for the finance deal that passes the numbers check", async () => {
    const key = ANSWER_KEYS.find((k) => k.id === "finance-close")!;
    const rec = recording(client);
    const out = await writeNarrative({ rows: key.assumptions, drivers: key.drivers }, rec.client);
    console.log(`narrative (attempts: ${out.attempts}):\n${out.markdown}`);
    expect(out.sections.length).toBeGreaterThan(0);
    saveRecording(key.id, "narrative", rec.calls, { attempts: out.attempts, markdown: out.markdown });
  });
});
