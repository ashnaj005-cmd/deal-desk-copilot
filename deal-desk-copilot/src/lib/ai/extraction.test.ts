import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ANSWER_KEYS } from "../../../fixtures/answer-keys";
import { scoreExtraction } from "../../../fixtures/score";
import { findProblems } from "../roi";
import { convert, quoteInNotes, toAssumptionTable, type RawExtraction, type RawRow } from "./extraction";

const transcript = (file: string) =>
  readFileSync(fileURLToPath(new URL(`../../../fixtures/transcripts/${file}`, import.meta.url)), "utf8");

const row = (r: Partial<RawRow> & Pick<RawRow, "key">): RawRow => ({
  label: "",
  stated: null,
  per: "none",
  count: null,
  percent: false,
  quote: null,
  reasonMissing: null,
  ...r,
});

describe("convert (code does the math, not the AI)", () => {
  it("turns hours per day into hours per week", () => {
    expect(convert(row({ key: "time.hoursSavedPerWeek", stated: 1.5, per: "day" })).value).toBe(7.5);
  });
  it("multiplies a per-item amount by the count", () => {
    expect(convert(row({ key: "costAvoided.hiresAvoided", stated: 55_000, per: "year", count: 2 })).value).toBe(110_000);
  });
  it("annualizes a monthly cost", () => {
    expect(convert(row({ key: "costAvoided.toolsReplaced", stated: 1500, per: "month" })).value).toBe(18_000);
  });
  it("turns a percent into a share", () => {
    expect(convert(row({ key: "revenue.winRate", stated: 30, percent: true })).value).toBe(0.3);
  });
  it("leaves plain values alone and says nothing", () => {
    expect(convert(row({ key: "time.users", stated: 12 }))).toEqual({ value: 12 });
  });
});

describe("quoteInNotes", () => {
  it("ignores markdown bold, curly quotes, spacing, and a trailing period", () => {
    expect(quoteInNotes("We’re  paying $18,000.", "**Dana:** We're paying $18,000 a year")).toBe(true);
  });
  it("rejects a paraphrase", () => {
    expect(quoteInNotes("We pay about eighteen thousand", "We pay $18,000 a year")).toBe(false);
  });
});

describe("toAssumptionTable guardrails", () => {
  const notes = "**Rob:** We have 12 reps. A few hours a week, maybe.";
  const raw = (rows: RawRow[], drivers: RawExtraction["drivers"] = ["time"]): RawExtraction => ({
    drivers,
    rows,
    vagueClaims: [],
  });

  it("starts every row unconfirmed, so nothing reaches the engine without the seller", () => {
    const t = toAssumptionTable(raw([row({ key: "time.users", stated: 12, quote: "We have 12 reps." })]), notes);
    expect(t.assumptions.every((a) => !a.confirmed)).toBe(true);
    expect(t.assumptions[0]).toMatchObject({ value: 12, source: "quote" });
  });

  it("drops a value whose quote is not in the notes", () => {
    const t = toAssumptionTable(raw([row({ key: "time.users", stated: 15, quote: "We have 15 reps." })]), notes);
    expect(t.assumptions[0].value).toBeNull();
    expect(t.assumptions[0].flag).toMatch(/not found/);
  });

  it("drops a value with no quote at all", () => {
    const t = toAssumptionTable(raw([row({ key: "time.users", stated: 12 })]), notes);
    expect(t.assumptions[0].value).toBeNull();
  });

  it("adds required rows the model skipped, as missing", () => {
    const t = toAssumptionTable(raw([]), notes);
    expect(t.assumptions.map((a) => a.key)).toEqual(
      expect.arrayContaining(["time.users", "time.hoursSavedPerWeek", "time.annualSalary", "offer.implementationCost"]),
    );
    expect(t.assumptions.every((a) => a.value === null)).toBe(true);
  });

  it("drops vague claims the model invented a quote for", () => {
    const t = toAssumptionTable(
      {
        drivers: ["time"],
        rows: [],
        vagueClaims: [
          { quote: "A few hours a week", why: "vague" },
          { quote: "triple revenue", why: "not said" },
        ],
      },
      notes,
    );
    expect(t.vagueClaims.map((c) => c.quote)).toEqual(["A few hours a week"]);
  });
});

describe("scoring against the answer keys", () => {
  it.each(ANSWER_KEYS)("a perfect extraction of $id passes, and is blocked until confirmed", (key) => {
    const notes = transcript(key.transcript);
    const rows = key.assumptions.map((a) =>
      row({ key: a.key as RawRow["key"], label: a.label, stated: a.value, quote: a.quote ?? null }),
    );
    const t = toAssumptionTable({ drivers: key.drivers, rows, vagueClaims: [] }, notes);
    expect(scoreExtraction(key, t).pass).toBe(true);
    expect(findProblems(t.assumptions, t.drivers).length).toBeGreaterThan(0);
  });

  it("a quote that merely shares a sentence with a vague claim still passes", () => {
    const key = ANSWER_KEYS.find((k) => k.id === "support-tickets")!;
    const notes = transcript(key.transcript);
    const sentence = "We have 20 support agents and ticket volume is up about 30% since we added two new regions.";
    const rows = key.assumptions.map((a) =>
      row({ key: a.key as RawRow["key"], stated: a.value, quote: a.key === "time.users" ? sentence : (a.quote ?? null) }),
    );
    const good = toAssumptionTable({ drivers: key.drivers, rows, vagueClaims: [] }, notes);
    expect(scoreExtraction(key, good).pass).toBe(true);

    const bad = toAssumptionTable(
      { drivers: key.drivers, rows: rows.map((r) => (r.key === "time.users" ? { ...r, stated: 30 } : r)), vagueClaims: [] },
      notes,
    );
    expect(scoreExtraction(key, bad).usedVagueClaim).toHaveLength(1);
  });

  it("an extraction that turns a vague claim into a number fails", () => {
    const key = ANSWER_KEYS.find((k) => k.id === "messy-call")!;
    const t = toAssumptionTable(
      {
        drivers: ["time", "revenue"],
        rows: [row({ key: "time.hoursSavedPerWeek", stated: 3, per: "week", quote: "A few hours a week, maybe." })],
        vagueClaims: [],
      },
      transcript(key.transcript),
    );
    const s = scoreExtraction(key, t);
    expect(s.pass).toBe(false);
    expect(s.invented.length + s.usedVagueClaim.length).toBeGreaterThan(0);
  });
});
