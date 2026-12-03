import { describe, expect, it } from "vitest";
import {
  buildBusinessCase,
  DEFAULT_SCENARIOS,
  loadedHourlyCost,
  runScenario,
  sensitivity,
  type DealInputs,
} from "./index";

/**
 * The worked example from the Phase 0 spec:
 * 12 SDRs save 7.5 hrs/week over 48 weeks, $75k salary, 1.3 load factor.
 * Offer: $1,200/seat/year x 12 seats + $5,000 setup.
 */
const SDR_DEAL: DealInputs = {
  time: {
    users: 12,
    hoursSavedPerWeek: 7.5,
    workingWeeksPerYear: 48,
    annualSalary: 75_000,
    loadFactor: 1.3,
    hoursPerYear: 2080,
  },
  offer: { pricePerSeatAnnual: 1200, seats: 12, implementationCost: 5000 },
};

describe("worked example from the spec", () => {
  const result = buildBusinessCase(SDR_DEAL);
  const { conservative: c, expected: e, aggressive: a } = result.scenarios;

  it("computes loaded hourly cost and gross time value", () => {
    expect(loadedHourlyCost(SDR_DEAL.time!)).toBeCloseTo(46.875, 3);
    expect(result.grossTimeValue).toBeCloseTo(202_500, 0);
  });

  it("matches the conservative row", () => {
    expect(c.annualBenefit.total).toBeCloseTo(55_687.5, 1);
    expect(c.year1Cost).toBeCloseTo(22_310, 1);
    expect(c.totalCost).toBeCloseTo(55_430, 1);
    expect(c.paybackMonths!).toBeCloseTo(4.81, 2);
    expect(c.netValue).toBeCloseTo(111_632.5, 1);
    expect(c.roi).toBeCloseTo(2.014, 3); // 201%
  });

  it("matches the expected row", () => {
    expect(e.annualBenefit.total).toBeCloseTo(113_906.25, 1);
    expect(e.year1Cost).toBe(19_400);
    expect(e.paybackMonths!).toBeCloseTo(2.04, 2);
    expect(e.netValue).toBeCloseTo(293_518.75, 1);
    expect(e.roi).toBeCloseTo(6.09, 2); // 609%
  });

  it("matches the aggressive row", () => {
    expect(a.annualBenefit.total).toBeCloseTo(164_025, 1);
    expect(a.paybackMonths!).toBeCloseTo(1.42, 2);
    expect(a.netValue).toBeCloseTo(443_875, 1);
    expect(a.roi).toBeCloseTo(9.21, 2); // 921%
  });

  it("sets cost of inaction from the expected case", () => {
    expect(result.costOfInactionMonthly).toBeCloseTo(113_906.25 / 12, 2);
  });

  it("orders scenarios conservative < expected < aggressive", () => {
    expect(c.netValue).toBeLessThan(e.netValue);
    expect(e.netValue).toBeLessThan(a.netValue);
  });
});

describe("drivers", () => {
  it("excludes revenue from the conservative case only", () => {
    const deal: DealInputs = {
      revenue: { extraOpportunitiesPerYear: 10, winRate: 0.2, averageContractValue: 50_000 },
      offer: { flatAnnualFee: 20_000, implementationCost: 0 },
    };
    const r = buildBusinessCase(deal).scenarios;
    expect(r.conservative.annualBenefit.revenue).toBe(0);
    expect(r.conservative.paybackMonths).toBeNull();
    expect(r.expected.annualBenefit.revenue).toBeCloseTo(10 * 0.2 * 50_000 * 0.75, 2);
  });

  it("does not haircut hard cost avoided", () => {
    const deal: DealInputs = {
      costAvoided: { toolsReplaced: 30_000, hiresAvoided: 0, contractorSpendCut: 10_000 },
      offer: { flatAnnualFee: 10_000, implementationCost: 0 },
    };
    const r = buildBusinessCase(deal).scenarios;
    expect(r.conservative.annualBenefit.costAvoided).toBe(40_000);
    expect(r.aggressive.annualBenefit.costAvoided).toBe(40_000);
  });

  it("supports a flat annual fee", () => {
    const deal: DealInputs = { ...SDR_DEAL, offer: { flatAnnualFee: 14_400, implementationCost: 5000 } };
    expect(runScenario(deal, DEFAULT_SCENARIOS.expected).year1Cost).toBe(19_400);
  });

  it("respects a custom horizon", () => {
    const r = buildBusinessCase({ ...SDR_DEAL, horizonYears: 1 }).scenarios.expected;
    expect(r.totalCost).toBe(19_400);
    expect(r.totalBenefit).toBeCloseTo(113_906.25, 1);
  });
});

describe("validation", () => {
  it("rejects a deal with no value drivers", () => {
    expect(() => buildBusinessCase({ offer: { flatAnnualFee: 1, implementationCost: 0 } })).toThrow(
      /value driver/,
    );
  });

  it("rejects negative and non-finite inputs", () => {
    const bad = { ...SDR_DEAL, time: { ...SDR_DEAL.time!, users: -1 } };
    expect(() => buildBusinessCase(bad)).toThrow(/non-negative/);
    const nan = { ...SDR_DEAL, time: { ...SDR_DEAL.time!, annualSalary: NaN } };
    expect(() => buildBusinessCase(nan)).toThrow(/non-negative/);
  });

  it("rejects a win rate above 1", () => {
    const deal: DealInputs = {
      revenue: { extraOpportunitiesPerYear: 1, winRate: 20, averageContractValue: 1 },
      offer: { flatAnnualFee: 1, implementationCost: 0 },
    };
    expect(() => buildBusinessCase(deal)).toThrow(/winRate/);
  });

  it("rejects an offer with no price", () => {
    expect(() => buildBusinessCase({ ...SDR_DEAL, offer: { implementationCost: 0 } })).toThrow(/Offer/);
  });
});

describe("sensitivity", () => {
  it("does not flag the worked example (worst case stays under 12 months)", () => {
    const report = sensitivity(SDR_DEAL);
    expect(report.rows.map((r) => r.input)).toContain("time.hoursSavedPerWeek");
    expect(report.worstPaybackMonths!).toBeLessThan(12);
    expect(report.flagged).toBe(false);
  });

  it("stress-tests contractor spend and seat count", () => {
    const deal: DealInputs = {
      ...SDR_DEAL,
      costAvoided: { toolsReplaced: 0, hiresAvoided: 0, contractorSpendCut: 24_000 },
    };
    const inputs = sensitivity(deal).rows.map((r) => r.input);
    expect(inputs).toContain("costAvoided.contractorSpendCut");
    expect(inputs).toContain("offer.seats");
    const contractor = sensitivity(deal).rows.find((r) => r.input === "costAvoided.contractorSpendCut")!;
    expect(contractor.low!).toBeGreaterThan(contractor.base!); // less savings -> slower payback
  });

  it("flags a thin deal whose conservative payback can pass 12 months", () => {
    const thin = { ...SDR_DEAL, time: { ...SDR_DEAL.time!, hoursSavedPerWeek: 2 } };
    const report = sensitivity(thin);
    expect(report.flagged).toBe(true);
  });
});
