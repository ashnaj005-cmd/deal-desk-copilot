/**
 * Live eval: runs the real Claude extraction on every mock transcript and
 * scores it against fixtures/answer-keys.ts. Costs a few cents per run.
 *
 *   npm run eval              # all five
 *   npm run eval -- messy     # only ids containing "messy"
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ANSWER_KEYS } from "../fixtures/answer-keys";
import { scoreExtraction } from "../fixtures/score";
import { extractAssumptions } from "../src/lib/ai/extract";

const filter = process.argv[2];
const keys = ANSWER_KEYS.filter((k) => !filter || k.id.includes(filter));

const results = await Promise.all(
  keys.map(async (key) => {
    const notes = readFileSync(fileURLToPath(new URL(`../fixtures/transcripts/${key.transcript}`, import.meta.url)), "utf8");
    const started = Date.now();
    try {
      const got = await extractAssumptions(notes);
      return { key, got, score: scoreExtraction(key, got), ms: Date.now() - started };
    } catch (err) {
      return { key, error: err instanceof Error ? err.message : String(err), ms: Date.now() - started };
    }
  }),
);

let passed = 0;
for (const r of results) {
  const secs = (r.ms / 1000).toFixed(1);
  if ("error" in r) {
    console.log(`\n✗ ${r.key.id} (${secs}s) ERROR: ${r.error}`);
    continue;
  }
  const s = r.score;
  if (s.pass) passed++;
  console.log(`\n${s.pass ? "✓" : "✗"} ${s.id} (${secs}s): ${s.correct.length}/${r.key.assumptions.length} inputs correct`);
  for (const line of [...s.wrong, ...s.missed, ...s.invented, ...s.usedVagueClaim]) console.log(`    ${line}`);
  if (!s.driversOk) console.log(`    drivers: got ${r.got.drivers.join(", ")}, expected ${r.key.drivers.join(", ")}`);
  const extra = r.got.drivers.filter((d) => !r.key.drivers.includes(d));
  if (extra.length) console.log(`    warning: extra driver ${extra.join(", ")} (seller has to untick it)`);
  for (const a of r.got.assumptions) {
    if (a.conversion) console.log(`    converted ${a.key}: ${a.conversion} = ${a.value}`);
  }
  if (r.got.vagueClaims.length) {
    console.log(`    vague claims flagged: ${r.got.vagueClaims.map((c) => `"${c.quote}"`).join("; ")}`);
  }
}
console.log(`\n${passed}/${results.length} transcripts pass`);
process.exit(passed === results.length ? 0 : 1);
