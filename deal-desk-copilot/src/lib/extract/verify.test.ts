import { describe, expect, it } from "vitest";
import { crossCheckOffer, offerRows } from "./offer";
import type { ExtractedRow } from "./schema";
import { normalize, verifyExtraction, verifyRow } from "./verify";

const NOTES = `**Priya:** We have 12 SDRs. It would save us an hour and a half a day per rep.
Base is around $75,000. We pay “$18,000 a year” for a tool.`;

const r = (p: Partial<ExtractedRow> & Pick<ExtractedRow, "key">): ExtractedRow => ({
  value: null,
  unit: "",
  quote: null,
  formula: null,
  ...p,
});

describe("verifyRow", () => {
  it("keeps a verbatim quote that states the value", () => {
    const row = verifyRow(r({ key: "time.users", value: 12, quote: "We have 12 SDRs." }), NOTES);
    expect(row).toMatchObject({ value: 12, source: "quote", quote: "We have 12 SDRs.", confirmed: false });
  });

  it("matches quotes across curly quotes, markdown, and line breaks", () => {
    expect(normalize("“a”\n  b **c**")).toBe('"a" b c');
    const row = verifyRow(r({ key: "costAvoided.toolsReplaced", value: 18_000, quote: 'We pay "$18,000 a year"' }), NOTES);
    expect(row.value).toBe(18_000);
  });

  it("keeps a checked, grounded formula", () => {
    const row = verifyRow(
      r({ key: "time.hoursSavedPerWeek", value: 7.5, quote: "an hour and a half a day per rep", formula: "1.5*5" }),
      NOTES,
    );
    expect(row).toMatchObject({ value: 7.5, formula: "1.5*5" });
  });

  it("drops a value with no quote", () => {
    const row = verifyRow(r({ key: "time.users", value: 12 }), NOTES);
    expect(row).toMatchObject({ value: null, source: "seller" });
    expect(row.flag).toMatch(/no quote/);
  });

  it("drops a paraphrased quote but keeps it as a hint", () => {
    const row = verifyRow(r({ key: "time.users", value: 12, quote: "We've got 12 SDRs." }), NOTES);
    expect(row.value).toBeNull();
    expect(row.rejectedQuote).toBe("We've got 12 SDRs.");
  });

  it("drops a value the quote doesn't state", () => {
    expect(verifyRow(r({ key: "time.users", value: 15, quote: "We have 12 SDRs." }), NOTES).value).toBeNull();
  });

  it("drops a formula with the wrong result", () => {
    const row = verifyRow(
      r({ key: "time.hoursSavedPerWeek", value: 8, quote: "an hour and a half a day per rep", formula: "1.5 * 5" }),
      NOTES,
    );
    expect(row.flag).toMatch(/equals 7.5, not 8/);
  });
});

describe("verifyExtraction", () => {
  it("adds a missing row for every required input the model skipped", () => {
    const { rows } = verifyExtraction([], NOTES, ["time", "revenue"]);
    expect(rows.map((x) => x.key)).toEqual([
      "time.users",
      "time.hoursSavedPerWeek",
      "time.annualSalary",
      "revenue.extraOpportunitiesPerYear",
      "revenue.winRate",
      "revenue.averageContractValue",
    ]);
    expect(rows.every((x) => x.value === null && x.flag)).toBe(true);
  });

  it("keeps only the cost lines found, or all three as optional if none were", () => {
    const found = verifyExtraction(
      [r({ key: "costAvoided.toolsReplaced", value: 18_000, quote: "We pay “$18,000 a year”" })],
      NOTES,
      ["costAvoided"],
    );
    expect(found.rows.map((x) => x.key)).toEqual(["costAvoided.toolsReplaced"]);

    const none = verifyExtraction([], NOTES, ["costAvoided"]);
    expect(none.rows).toHaveLength(3);
    expect(none.rows.every((x) => x.optional)).toBe(true);
  });

  it("separates offer terms from the table rows", () => {
    const { rows, offerFromNotes } = verifyExtraction(
      [r({ key: "offer.flatAnnualFee", value: 75_000, quote: "Base is around $75,000." })],
      NOTES,
      ["time"],
    );
    expect(rows.some((x) => x.key.startsWith("offer."))).toBe(false);
    expect(offerFromNotes.map((x) => x.key)).toEqual(["offer.flatAnnualFee"]);
  });
});

describe("offer", () => {
  it("turns the form into confirmed seller rows, with implementation defaulting to 0", () => {
    const rows = offerRows({ pricing: "seat", pricePerSeatAnnual: 1200, seats: 12, implementationCost: null });
    expect(rows.map((x) => [x.key, x.value, x.source, x.confirmed])).toEqual([
      ["offer.pricePerSeatAnnual", 1200, "seller", true],
      ["offer.seats", 12, "seller", true],
      ["offer.implementationCost", 0, "seller", true],
    ]);
  });

  it("warns when the notes disagree with the form", () => {
    const form = offerRows({ pricing: "seat", pricePerSeatAnnual: 1000, seats: 12, implementationCost: 5000 });
    const notes = [
      { ...form[0], value: 1200, source: "quote" as const, quote: "pricing is $1,200 per seat per year" },
      { ...form[1], value: 12, source: "quote" as const, quote: "For 12 seats" },
    ];
    const warnings = crossCheckOffer(form, notes);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/form says \$1,000, but the notes say \$1,200/);
  });

  it("warns when the notes use a different pricing model", () => {
    const form = offerRows({ pricing: "flat", flatAnnualFee: 14_400, implementationCost: 0 });
    const notes = offerRows({ pricing: "seat", pricePerSeatAnnual: 1200, seats: 12, implementationCost: 0 }).slice(0, 1);
    expect(crossCheckOffer(form, notes)[0]).toMatch(/different pricing model/);
  });
});
