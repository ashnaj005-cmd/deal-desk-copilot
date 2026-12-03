import { describe, expect, it } from "vitest";
import { AssumptionError, buildBusinessCase, findProblems, toDealInputs, type Assumption } from "./index";

const row = (a: Partial<Assumption> & Pick<Assumption, "key" | "value">): Assumption => ({
  label: a.key,
  unit: "",
  source: "seller",
  confirmed: true,
  ...a,
});

const CONFIRMED: Assumption[] = [
  row({ key: "time.users", value: 12, source: "quote", quote: "We have 12 SDRs" }),
  row({ key: "time.hoursSavedPerWeek", value: 7.5, source: "quote", quote: "about 2 hours a day on research" }),
  row({ key: "time.annualSalary", value: 75_000 }),
  row({ key: "offer.pricePerSeatAnnual", value: 1200 }),
  row({ key: "offer.seats", value: 12 }),
  row({ key: "offer.implementationCost", value: 5000 }),
];

describe("assumptions table", () => {
  it("converts a confirmed table and fills defaults", () => {
    const inputs = toDealInputs(CONFIRMED, ["time"]);
    expect(inputs.time).toMatchObject({ workingWeeksPerYear: 48, loadFactor: 1.3, hoursPerYear: 2080 });
    expect(buildBusinessCase(inputs).scenarios.conservative.paybackMonths!).toBeCloseTo(4.81, 2);
  });

  it("blocks unconfirmed rows", () => {
    const table = CONFIRMED.map((a) => (a.key === "time.users" ? { ...a, confirmed: false } : a));
    expect(() => toDealInputs(table, ["time"])).toThrow(AssumptionError);
    expect(findProblems(table, ["time"])).toContain("time.users has not been confirmed.");
  });

  it("blocks missing values", () => {
    const table = CONFIRMED.map((a) => (a.key === "time.annualSalary" ? { ...a, value: null } : a));
    expect(findProblems(table, ["time"])).toContain("time.annualSalary is missing.");
  });

  it("requires a quote when the source is a quote", () => {
    const table = [...CONFIRMED.slice(1), row({ key: "time.users", value: 12, source: "quote" })];
    expect(findProblems(table, ["time"])).toContain("time.users is tagged as a quote but has no quote.");
  });

  it("requires a citation for benchmarks", () => {
    const table = [...CONFIRMED, row({ key: "time.loadFactor", value: 1.3, source: "benchmark" })];
    expect(findProblems(table, ["time"])).toContain("time.loadFactor is a benchmark with no citation.");
  });

  it("requires the inputs for each chosen driver", () => {
    expect(findProblems(CONFIRMED, ["time", "revenue"])).toContain(
      "revenue.winRate is required for the revenue driver.",
    );
  });
});
