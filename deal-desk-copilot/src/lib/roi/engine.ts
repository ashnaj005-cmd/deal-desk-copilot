import { DEFAULT_SCENARIOS, DEFAULTS, SCENARIO_ORDER } from "./scenarios";
import type {
  BusinessCaseResult,
  CostAvoidedInput,
  DealInputs,
  Offer,
  RevenueInput,
  Scenario,
  ScenarioName,
  ScenarioResult,
  TimeSavedInput,
} from "./types";

/** Loaded cost of one hour of work. */
export function loadedHourlyCost(t: TimeSavedInput): number {
  return (t.annualSalary * t.loadFactor) / t.hoursPerYear;
}

/** Annual value of time saved before any haircut. */
export function grossTimeValue(t: TimeSavedInput | undefined): number {
  if (!t) return 0;
  return t.users * t.hoursSavedPerWeek * t.workingWeeksPerYear * loadedHourlyCost(t);
}

export function timeSavedBenefit(t: TimeSavedInput | undefined, s: Scenario): number {
  return grossTimeValue(t) * s.realization * s.adoption;
}

/** Hard costs are not haircut: the buyer either stops paying them or doesn't. */
export function costAvoidedBenefit(c: CostAvoidedInput | undefined): number {
  if (!c) return 0;
  return c.toolsReplaced + c.hiresAvoided + c.contractorSpendCut;
}

export function revenueBenefit(r: RevenueInput | undefined, s: Scenario): number {
  if (!r || !s.includeRevenue) return 0;
  return r.extraOpportunitiesPerYear * r.winRate * r.averageContractValue * s.adoption;
}

export function annualSubscription(offer: Offer): number {
  if (offer.flatAnnualFee !== undefined) return offer.flatAnnualFee;
  if (offer.pricePerSeatAnnual !== undefined && offer.seats !== undefined) {
    return offer.pricePerSeatAnnual * offer.seats;
  }
  throw new Error("Offer needs either flatAnnualFee or pricePerSeatAnnual + seats.");
}

export function runScenario(inputs: DealInputs, s: Scenario): ScenarioResult {
  validate(inputs);
  const years = inputs.horizonYears ?? DEFAULTS.horizonYears;
  const uplift = 1 + s.costUplift;

  const time = timeSavedBenefit(inputs.time, s);
  const costAvoided = costAvoidedBenefit(inputs.costAvoided);
  const revenue = revenueBenefit(inputs.revenue, s);
  const total = time + costAvoided + revenue;

  const sub = annualSubscription(inputs.offer);
  const year1Cost = (sub + inputs.offer.implementationCost) * uplift;
  const totalCost = (sub * years + inputs.offer.implementationCost) * uplift;
  const totalBenefit = total * years;
  const netValue = totalBenefit - totalCost;

  return {
    scenario: s.name,
    annualBenefit: { time, costAvoided, revenue, total },
    annualSubscription: sub * uplift,
    year1Cost,
    totalCost,
    totalBenefit,
    netValue,
    roi: totalCost > 0 ? netValue / totalCost : 0,
    paybackMonths: total > 0 ? year1Cost / (total / 12) : null,
  };
}

export function buildBusinessCase(
  inputs: DealInputs,
  scenarios: Record<ScenarioName, Scenario> = DEFAULT_SCENARIOS,
): BusinessCaseResult {
  const results = Object.fromEntries(
    SCENARIO_ORDER.map((name) => [name, runScenario(inputs, scenarios[name])]),
  ) as Record<ScenarioName, ScenarioResult>;

  return {
    horizonYears: inputs.horizonYears ?? DEFAULTS.horizonYears,
    grossTimeValue: grossTimeValue(inputs.time),
    scenarios: results,
    costOfInactionMonthly: results.expected.annualBenefit.total / 12,
  };
}

/** Reject inputs that would produce a misleading case. */
export function validate(inputs: DealInputs): void {
  const errors: string[] = [];
  if (!inputs.time && !inputs.costAvoided && !inputs.revenue) {
    errors.push("At least one value driver is required.");
  }
  const nonNegative = (label: string, v: number | undefined) => {
    if (v !== undefined && (!Number.isFinite(v) || v < 0)) {
      errors.push(`${label} must be a non-negative number.`);
    }
  };
  if (inputs.time) {
    for (const [k, v] of Object.entries(inputs.time)) nonNegative(`time.${k}`, v);
    if (inputs.time.hoursPerYear === 0) errors.push("time.hoursPerYear cannot be 0.");
  }
  if (inputs.costAvoided) {
    for (const [k, v] of Object.entries(inputs.costAvoided)) nonNegative(`costAvoided.${k}`, v);
  }
  if (inputs.revenue) {
    for (const [k, v] of Object.entries(inputs.revenue)) nonNegative(`revenue.${k}`, v);
    if (inputs.revenue.winRate > 1) errors.push("revenue.winRate must be between 0 and 1.");
  }
  for (const [k, v] of Object.entries(inputs.offer)) nonNegative(`offer.${k}`, v);
  if (errors.length) throw new Error(errors.join(" "));
}
