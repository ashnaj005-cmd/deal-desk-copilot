import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildBusinessCase, findProblems, toDealInputs } from "../src/lib/roi";
import { ANSWER_KEYS } from "./answer-keys";

const transcript = (file: string) =>
  readFileSync(fileURLToPath(new URL(`./transcripts/${file}`, import.meta.url)), "utf8");

describe.each(ANSWER_KEYS)("answer key: $id", (key) => {
  const text = transcript(key.transcript);

  it("every quote appears verbatim in the transcript", () => {
    for (const a of key.assumptions) {
      if (a.quote) expect(text, `${a.key}: "${a.quote}"`).toContain(a.quote);
    }
  });

  it("every must-not-use claim really is in the transcript", () => {
    for (const claim of key.mustNotUse) expect(text).toContain(claim);
  });

  if (key.expectedMissing.length === 0) {
    it("runs through the engine with a positive conservative case", () => {
      const result = buildBusinessCase(toDealInputs(key.assumptions, key.drivers));
      expect(result.scenarios.conservative.paybackMonths).not.toBeNull();
      expect(result.scenarios.conservative.netValue).toBeGreaterThan(0);
    });
  } else {
    it("is blocked, with each missing input named", () => {
      const problems = findProblems(key.assumptions, key.drivers);
      for (const k of key.expectedMissing) {
        expect(problems.some((p) => p.startsWith(key.assumptions.find((a) => a.key === k)!.label))).toBe(true);
      }
      expect(() => toDealInputs(key.assumptions, key.drivers)).toThrow();
    });
  }
});
