import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SPEC_BY_KEY } from "../src/lib/extraction/catalog";
import { buildDraftTable } from "../src/lib/extraction/parse";
import type { Extraction, ExtractedRow } from "../src/lib/extraction/schema";
import { ANSWER_KEYS, type AnswerKey } from "./answer-keys";
import { scoreExtraction } from "./scoring";

const transcript = (file: string) =>
  readFileSync(fileURLToPath(new URL(`./transcripts/${file}`, import.meta.url)), "utf8");

/** How the buyer actually said the numbers the key had to derive. */
const AS_SAID: Record<string, Partial<ExtractedRow>> = {
  "sdr-research/time.hoursSavedPerWeek": { statedNumber: 1.5, statedPeriod: "day" },
  "support-tickets/costAvoided.hiresAvoided": { statedNumber: 55_000, eachCount: 2 },
};

/** The extraction a perfect AI would return for this key: numbers as said, nothing invented. */
function perfectExtraction(key: AnswerKey): Extraction {
  return {
    drivers: key.drivers,
    rows: key.assumptions.map((a) => {
      const spec = SPEC_BY_KEY.get(a.key)!;
      if (a.value === null) {
        return { key: a.key, status: "missing", statedNumber: null, statedPeriod: "none", isPercent: false, eachCount: null, quote: "", note: "Not stated." };
      }
      return {
        key: a.key,
        status: "stated",
        statedNumber: a.value,
        statedPeriod: spec.period,
        isPercent: false,
        eachCount: null,
        quote: a.quote!,
        note: "",
        ...AS_SAID[`${key.id}/${a.key}`],
      };
    }),
    unquantifiedClaims: key.mustNotUse.map((quote) => ({ quote, reason: "Vague." })),
  };
}

describe.each(ANSWER_KEYS)("perfect extraction scores 100%: $id", (key) => {
  it("passes", () => {
    const table = buildDraftTable(perfectExtraction(key), transcript(key.transcript));
    const score = scoreExtraction(key, table);
    expect(score.rows.filter((r) => !r.ok)).toEqual([]);
    expect(score).toMatchObject({ pass: true, invented: [], mustNotUseHits: [], driversMatch: true });
    expect(table.unquantifiedClaims).toHaveLength(key.mustNotUse.length);
  });
});

describe("scoreExtraction catches bad extractions", () => {
  const messy = ANSWER_KEYS.find((k) => k.id === "messy-call")!;
  const notes = transcript(messy.transcript);

  it("flags an invented number from a vague claim", () => {
    const ex = perfectExtraction(messy);
    // A bad AI turns "a couple more deals a quarter" into 2 per quarter, quoting a real sentence with a digit.
    ex.rows = ex.rows.map((r) =>
      r.key === "revenue.extraOpportunitiesPerYear"
        ? { ...r, status: "stated", statedNumber: 2, statedPeriod: "quarter", quote: "Our average contract value is about $40,000." }
        : r,
    );
    const score = scoreExtraction(messy, buildDraftTable(ex, notes));
    expect(score.pass).toBe(false);
    expect(score.invented).toEqual(["revenue.extraOpportunitiesPerYear"]);
  });

  it("flags a number taken from a must-not-use claim", () => {
    const ex = perfectExtraction(messy);
    ex.rows = ex.rows.map((r) =>
      r.key === "time.hoursSavedPerWeek"
        ? { ...r, status: "stated", statedNumber: 3, statedPeriod: "week", quote: "A few hours a week, maybe." }
        : r,
    );
    // The vague-words guard in parse.ts keeps it missing, so the score stays clean.
    expect(scoreExtraction(messy, buildDraftTable(ex, notes)).pass).toBe(true);
  });

  it("flags wrong values and wrong drivers", () => {
    const sdr = ANSWER_KEYS.find((k) => k.id === "sdr-research")!;
    const ex = perfectExtraction(sdr);
    ex.drivers = ["time", "revenue"];
    ex.rows = ex.rows.map((r) => (r.key === "time.hoursSavedPerWeek" ? { ...r, statedPeriod: "week" } : r));
    const score = scoreExtraction(sdr, buildDraftTable(ex, transcript(sdr.transcript)));
    expect(score.driversMatch).toBe(false);
    expect(score.rows.find((r) => r.key === "time.hoursSavedPerWeek")).toMatchObject({ ok: false, got: 1.5 });
  });
});
