import { describe, expect, it } from "vitest";
import { ANSWER_KEYS } from "../../../fixtures/answer-keys";
import { findNumbers } from "../numbers";
import { runCase } from "./case";
import { checkNarrativeNumbers } from "./check";
import type { TableRow } from "./results-table";

const TABLE: TableRow[] = [
  { section: "Inputs", label: "SDRs", display: "12 people" },
  { section: "Inputs", label: "SDR base salary", display: "$75,000" },
  { section: "Inputs", label: "Hours saved", display: "7.5 hours/week" },
  { section: "Scenario settings", label: "Conservative: adoption", display: "55%" },
  { section: "Results", label: "Conservative: 3-year ROI", display: "201%" },
  { section: "Results", label: "Conservative: payback", display: "4.8 months" },
  { section: "Results", label: "Conservative: year-1 cost", display: "$22,310" },
];

describe("findNumbers", () => {
  it("reads dollars, percents, decimals, and suffixes", () => {
    const t = findNumbers("$75,000 and 201% over 4.8 months, $75k, $1.2M, 30 percent");
    expect(t.map((x) => [x.kind, x.value])).toEqual([
      ["usd", 75000],
      ["pct", 201],
      ["plain", 4.8],
      ["usd", 75000],
      ["usd", 1200000],
      ["pct", 30],
    ]);
  });

  it("does not read digits inside words or a trailing period as a decimal", () => {
    expect(findNumbers("Q4 and B2B")).toEqual([]);
    expect(findNumbers("It costs $22,310.").map((t) => t.value)).toEqual([22310]);
  });
});

describe("checkNarrativeNumbers", () => {
  it("passes when every number is in the table", () => {
    const r = checkNarrativeNumbers(
      "For 12 SDRs earning $75,000, the conservative case pays back in 4.8 months on a year-1 cost of $22,310, a 3-year ROI of 201% at 55% adoption. That is $75k each.",
      TABLE,
    );
    expect(r).toEqual({ ok: true, checked: 9, problems: [] });
  });

  it("rejects numbers the engine did not produce", () => {
    const r = checkNarrativeNumbers("Payback in 5 months saves $90,000, a 200% ROI.", TABLE);
    expect(r.ok).toBe(false);
    expect(r.problems.map((p) => p.text)).toEqual(["5", "$90,000", "200%"]);
  });

  it("rejects rounding and derived figures", () => {
    const r = checkNarrativeNumbers("Roughly $22,000 in year 1, about 4.8 months, or $1,859 a month.", TABLE);
    expect(r.problems.map((p) => p.text)).toEqual(["$22,000", "$1,859"]);
  });

  it("checks the kind of number, not just the value", () => {
    // 55 appears as a percent in the table, so "$55" is not allowed; 12 is a plain count, so "12%" is not.
    const r = checkNarrativeNumbers("It costs $55 and lifts output 12%.", TABLE);
    expect(r.problems.map((p) => p.text)).toEqual(["$55", "12%"]);
  });

  it("rejects spelled-out quantities that would dodge the check", () => {
    const r = checkNarrativeNumbers("This could double the pipeline and save twelve hours, half of it in Q1.", TABLE);
    expect(r.problems.map((p) => p.text)).toEqual(["double", "twelve", "half"]);
    expect(r.ok).toBe(false);
  });

  it("allows numbers from the table's own labels (year-1, 3-year)", () => {
    expect(checkNarrativeNumbers("Year-1 cost and 3-year ROI.", TABLE).ok).toBe(true);
  });

  it("accepts a narrative built only from a real results table", () => {
    const key = ANSWER_KEYS.find((k) => k.id === "sdr-research")!;
    const { table } = runCase(key.assumptions, key.drivers);
    const byLabel = (l: string) => table.find((r) => r.label === l)!.display;
    const text = `The conservative case pays back in ${byLabel("Conservative: payback")} with a 3-year ROI of ${byLabel(
      "Conservative: 3-year ROI",
    )} and ${byLabel("Conservative: 3-year net value")} in net value.`;
    expect(checkNarrativeNumbers(text, table)).toMatchObject({ ok: true, checked: 4 });
    expect(checkNarrativeNumbers(`${text} Revenue could add $50,000.`, table).ok).toBe(false);
  });
});

describe("results table", () => {
  it("matches the README figures for the SDR deal", () => {
    const key = ANSWER_KEYS.find((k) => k.id === "sdr-research")!;
    const { table } = runCase(key.assumptions, key.drivers);
    const get = (l: string) => table.find((r) => r.label === l)?.display;
    expect(get("Conservative: payback")).toBe("4.8 months");
    expect(get("Conservative: 3-year ROI")).toBe("201%");
    expect(get("SDRs")).toBe("12 people");
    expect(get("Price per seat")).toBe("$1,200");
    expect(get("Flagged")).toMatch(/^No/);
  });

  it("refuses to build from an unconfirmed table", () => {
    const key = ANSWER_KEYS.find((k) => k.id === "sdr-research")!;
    const rows = key.assumptions.map((a, i) => (i === 0 ? { ...a, confirmed: false } : a));
    expect(() => runCase(rows, key.drivers)).toThrow(/not been confirmed/);
  });
});
