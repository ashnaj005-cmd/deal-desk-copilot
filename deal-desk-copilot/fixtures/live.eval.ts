/**
 * Live eval: runs Claude on the 5 mock transcripts and scores the results.
 * Calls the real Claude API, so it costs money and is not part of `npm test`.
 *
 *   ANTHROPIC_API_KEY=... npm run eval
 *
 * For each transcript:
 *   1. Extraction is scored against fixtures/answer-keys.ts.
 *   2. If the extraction is complete, every row is confirmed (as a seller would)
 *      and the narrative is written, then number-checked against the results table.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { extractAssumptions } from "../src/lib/ai/extract";
import { writeNarrative } from "../src/lib/ai/narrative";
import { findProblems } from "../src/lib/roi";
import { ANSWER_KEYS } from "./answer-keys";
import { scoreExtraction } from "./scoring";

const transcript = (file: string) =>
  readFileSync(fileURLToPath(new URL(`./transcripts/${file}`, import.meta.url)), "utf8");

const hasKey = Boolean(process.env.ANTHROPIC_API_KEY);

describe.skipIf(!hasKey).concurrent.each(ANSWER_KEYS)("live: $id", (key) => {
  it("extracts the answer key, then writes a narrative that passes the number check", { timeout: 300_000 }, async () => {
    const notes = transcript(key.transcript);
    const table = await extractAssumptions(notes);
    const score = scoreExtraction(key, table);

    const lines = [
      `\n[${key.id}] extraction ${score.correct}/${score.total} rows, drivers ${score.driversMatch ? "match" : `MISMATCH (${table.drivers.join(", ")})`}`,
      ...score.rows.filter((r) => !r.ok).map((r) => `  ✗ ${r.key}: expected ${r.expected}, got ${r.got}`),
      ...score.invented.map((k) => `  ✗ invented a value for ${k}`),
      ...score.mustNotUseHits.map((h) => `  ✗ ${h.key} used "${h.claim}"`),
      `  kept out of the math: ${table.unquantifiedClaims.map((c) => `"${c.quote}"`).join("; ") || "(none)"}`,
    ];

    // The seller confirms every row that has a value.
    const confirmed = table.rows.map((r) => ({ ...r, confirmed: r.value !== null }));
    const problems = findProblems(confirmed, table.drivers);
    if (problems.length) {
      lines.push(`  case blocked (${problems.length}): ${problems.join(" ")}`);
    } else {
      const n = await writeNarrative(confirmed, table.drivers);
      lines.push(
        `  narrative: ${n.check.ok ? "number check PASSED" : "number check FAILED"} (${n.check.checked} numbers, ${n.attempts} draft${n.attempts > 1 ? "s" : ""})`,
        ...n.check.problems.map((p) => `  ✗ "${p.text}" ${p.reason}`),
        `  headline: ${n.narrative.headline}`,
      );
      expect(n.check.ok, "narrative number check").toBe(true);
    }
    console.log(lines.join("\n"));

    expect(score.pass, `extraction for ${key.id}`).toBe(true);
    expect(problems.length > 0, "blocked iff the key expects missing inputs").toBe(key.expectedMissing.length > 0);
  });
});

it.runIf(!hasKey)("live eval skipped: ANTHROPIC_API_KEY is not set", () => {});
