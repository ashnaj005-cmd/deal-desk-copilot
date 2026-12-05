import { describe, expect, it } from "vitest";
import { findProblems, toDealInputs } from "../roi";
import { SPEC_BY_KEY } from "./catalog";
import { buildDraftTable, checkRow, convertStated, normalizeText, numberInQuote, quoteInNotes } from "./parse";
import type { Extraction, ExtractedRow } from "./schema";

const NOTES = `**Priya:** Sure. We have 12 SDRs on the team right now.
**Priya:** If the briefs are actually good, I'd guess it would save us an hour and a half a day per rep.
**Priya:** Base is around $75,000. That's before commission.
**Jordan:** On our side, pricing is $1,200 per seat per year. For 12 seats there's a one-time $5,000 onboarding fee.
**Keisha:** We have approval to hire 2 more agents next year at about $55,000 each, loaded.
**Rob:** A few hours a week, maybe. I don't really know.
**Rob:** Honestly, I think this could double our pipeline.
**Dana:** We spend about $2,000 a month on the add-on.
**Ops:** Our late-stage win rate is 25%.`;

const row = (over: Partial<ExtractedRow>): ExtractedRow => ({
  key: "time.users",
  status: "stated",
  statedNumber: 12,
  statedPeriod: "none",
  isPercent: false,
  eachCount: null,
  quote: "We have 12 SDRs on the team right now.",
  note: "",
  ...over,
});

describe("quote checks", () => {
  it("finds quotes despite markdown, curly quotes, and extra spaces", () => {
    expect(quoteInNotes("We have 12 SDRs  on the team right now.", NOTES)).toBe(true);
    expect(quoteInNotes("I’d guess it would save us an hour and a half a day per rep", NOTES)).toBe(true);
    expect(quoteInNotes("Priya: Sure. We have 12 SDRs", NOTES)).toBe(true);
  });

  it("rejects paraphrases and empty quotes", () => {
    expect(quoteInNotes("We have twelve SDRs", NOTES)).toBe(false);
    expect(quoteInNotes("", NOTES)).toBe(false);
    expect(quoteInNotes("  ...  ", NOTES)).toBe(false);
  });

  it("normalizes text", () => {
    expect(normalizeText("**A:**  “hi” — ok")).toBe('A: "hi" - ok');
  });

  it("finds numbers written as digits or words", () => {
    expect(numberInQuote(75000, "Base is around $75,000.")).toBe(true);
    expect(numberInQuote(1.5, "an hour and a half a day")).toBe(true);
    expect(numberInQuote(2, "hire 2 more agents")).toBe(true);
    expect(numberInQuote(3, "two or so")).toBe(false);
  });
});

describe("convertStated (code does the math)", () => {
  const spec = (k: Parameters<typeof SPEC_BY_KEY.get>[0]) => SPEC_BY_KEY.get(k)!;

  it("turns per-day hours into per-week hours", () => {
    const r = convertStated(spec("time.hoursSavedPerWeek"), row({ key: "time.hoursSavedPerWeek", statedNumber: 1.5, statedPeriod: "day" }));
    expect(r).toEqual({ value: 7.5, derivation: "1.5 per day × 5 workdays = 7.5" });
  });

  it("multiplies 'each' amounts by the count", () => {
    const r = convertStated(spec("costAvoided.hiresAvoided"), row({ key: "costAvoided.hiresAvoided", statedNumber: 55000, eachCount: 2 }));
    expect(r).toMatchObject({ value: 110000 });
  });

  it("annualizes monthly and quarterly dollars", () => {
    expect(convertStated(spec("costAvoided.toolsReplaced"), row({ statedNumber: 2000, statedPeriod: "month" }))).toMatchObject({ value: 24000 });
    expect(convertStated(spec("revenue.extraOpportunitiesPerYear"), row({ statedNumber: 3, statedPeriod: "quarter" }))).toMatchObject({ value: 12 });
  });

  it("turns percentages into shares only where a share is expected", () => {
    expect(convertStated(spec("revenue.winRate"), row({ statedNumber: 25, isPercent: true }))).toMatchObject({ value: 0.25 });
    expect(convertStated(spec("revenue.winRate"), row({ statedNumber: 0.25 }))).toMatchObject({ value: 0.25 });
    expect(convertStated(spec("costAvoided.contractorSpendCut"), row({ statedNumber: 40, isPercent: true }))).toHaveProperty("error");
    expect(convertStated(spec("revenue.winRate"), row({ statedNumber: 140, isPercent: true }))).toHaveProperty("error");
  });

  it("refuses conversions that need a judgment call", () => {
    expect(convertStated(spec("time.hoursSavedPerWeek"), row({ statedNumber: 20, statedPeriod: "month" }))).toHaveProperty("error");
    expect(convertStated(spec("time.annualSalary"), row({ statedNumber: 1500, statedPeriod: "week" }))).toHaveProperty("error");
    expect(convertStated(spec("time.hoursSavedPerWeek"), row({ statedNumber: 6, statedPeriod: "none" }))).toHaveProperty("error");
  });
});

describe("checkRow (never trusts the AI's word alone)", () => {
  it("accepts a verified quote and starts unconfirmed", () => {
    const r = checkRow(row({}), NOTES);
    expect(r).toMatchObject({ value: 12, source: "quote", confirmed: false, warnings: [] });
  });

  it("drops the number when the quote is not in the notes", () => {
    const r = checkRow(row({ quote: "We have about 12 SDRs." }), NOTES);
    expect(r.value).toBeNull();
    expect(r.warnings[0]).toMatch(/not in the notes/);
  });

  it("keeps vague claims missing even if the AI put a number on them", () => {
    const r = checkRow(row({ key: "time.hoursSavedPerWeek", statedNumber: 3, statedPeriod: "week", quote: "A few hours a week, maybe." }), NOTES);
    expect(r.value).toBeNull();
    expect(r.warnings[0]).toMatch(/too vague/);
  });

  it("warns when the number is not written in the quote", () => {
    const r = checkRow(row({ statedNumber: 14 }), NOTES);
    expect(r.value).toBe(14);
    expect(r.warnings[0]).toMatch(/not written in the quote/);
  });

  it("keeps missing rows missing", () => {
    const r = checkRow(row({ status: "missing", statedNumber: null, quote: "", note: "Rep count not given." }), NOTES);
    expect(r).toMatchObject({ value: null, source: "seller", warnings: ["Rep count not given."] });
  });

  it("rejects negative numbers", () => {
    expect(checkRow(row({ statedNumber: -12 }), NOTES).value).toBeNull();
  });
});

describe("buildDraftTable", () => {
  const extraction: Extraction = {
    drivers: ["time"],
    rows: [
      row({}),
      row({ key: "time.hoursSavedPerWeek", statedNumber: 1.5, statedPeriod: "day", quote: "it would save us an hour and a half a day per rep" }),
      row({ key: "time.annualSalary", statedNumber: 75000, quote: "Base is around $75,000." }),
      row({ key: "offer.pricePerSeatAnnual", statedNumber: 1200, statedPeriod: "year", quote: "pricing is $1,200 per seat per year" }),
      row({ key: "offer.seats", statedNumber: 12, quote: "For 12 seats" }),
      row({ key: "offer.implementationCost", statedNumber: 5000, quote: "a one-time $5,000 onboarding fee" }),
      row({ key: "offer.flatAnnualFee", status: "missing", statedNumber: null, quote: "" }),
      row({ key: "revenue.winRate", status: "missing", statedNumber: null, quote: "" }),
    ],
    unquantifiedClaims: [
      { quote: "this could double our pipeline", reason: "Aspirational." },
      { quote: "made-up claim", reason: "Not in notes." },
    ],
  };

  it("builds rows for the drivers, with engine defaults shown", () => {
    const t = buildDraftTable(extraction, NOTES);
    expect(t.drivers).toEqual(["time"]);
    expect(t.rows.map((r) => r.key)).toEqual([
      "time.users",
      "time.hoursSavedPerWeek",
      "time.annualSalary",
      "time.workingWeeksPerYear",
      "time.loadFactor",
      "time.hoursPerYear",
      "offer.pricePerSeatAnnual",
      "offer.seats",
      "offer.implementationCost",
    ]);
    expect(t.rows.find((r) => r.key === "time.loadFactor")).toMatchObject({ value: 1.3, source: "default", confirmed: false });
    expect(t.unquantifiedClaims).toHaveLength(1); // the made-up quote is dropped
  });

  it("is blocked until the seller confirms, then runs through toDealInputs", () => {
    const t = buildDraftTable(extraction, NOTES);
    expect(findProblems(t.rows, t.drivers).length).toBe(t.rows.length);
    expect(() => toDealInputs(t.rows, t.drivers)).toThrow();
    const confirmed = t.rows.map((r) => ({ ...r, confirmed: true }));
    expect(toDealInputs(confirmed, t.drivers).time).toMatchObject({ users: 12, hoursSavedPerWeek: 7.5, annualSalary: 75000 });
  });

  it("adds a driver when the AI stated a number for it, and leaves its other rows missing", () => {
    const t = buildDraftTable(
      { ...extraction, rows: [...extraction.rows, row({ key: "revenue.winRate", statedNumber: 25, isPercent: true, quote: "Our late-stage win rate is 25%." })] },
      NOTES,
    );
    expect(t.drivers).toEqual(["time", "revenue"]);
    expect(t.rows.find((r) => r.key === "revenue.winRate")?.value).toBe(0.25);
    expect(t.rows.find((r) => r.key === "revenue.averageContractValue")?.value).toBeNull();
  });

  it("shows a flat fee alone when only a flat fee was quoted", () => {
    const t = buildDraftTable(
      {
        drivers: ["costAvoided"],
        rows: [
          row({ key: "costAvoided.toolsReplaced", statedNumber: 2000, statedPeriod: "month", quote: "We spend about $2,000 a month on the add-on." }),
          row({ key: "offer.flatAnnualFee", statedNumber: 1200, statedPeriod: "year", quote: "pricing is $1,200 per seat per year" }),
        ],
        unquantifiedClaims: [],
      },
      NOTES,
    );
    expect(t.rows.map((r) => r.key)).toEqual(["costAvoided.toolsReplaced", "offer.flatAnnualFee", "offer.implementationCost"]);
    expect(t.rows[0]).toMatchObject({ value: 24000, derivation: "2,000 per month × 12 = 24,000" });
  });
});
