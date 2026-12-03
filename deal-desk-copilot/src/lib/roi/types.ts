/**
 * Types for the Deal Desk Copilot ROI engine.
 *
 * Design rule: the engine is pure math. It never calls the AI, and the AI
 * never calls it directly. Every number that reaches the engine has been
 * confirmed by the seller (see assumptions.ts).
 */

/** Time saved: people x hours saved x loaded hourly cost. */
export interface TimeSavedInput {
  users: number;
  hoursSavedPerWeek: number; // per user
  workingWeeksPerYear: number; // default 48
  annualSalary: number; // per user, USD
  loadFactor: number; // benefits + overhead, default 1.3
  hoursPerYear: number; // default 2080
}

/** Hard costs the buyer stops paying (all annual, USD). */
export interface CostAvoidedInput {
  toolsReplaced: number;
  hiresAvoided: number;
  contractorSpendCut: number;
}

/** Extra revenue. The least certain driver, so it is excluded from the conservative case. */
export interface RevenueInput {
  extraOpportunitiesPerYear: number;
  winRate: number; // 0..1
  averageContractValue: number; // USD
}

export interface Offer {
  /** Annual subscription. Either seats x price, or a flat fee. */
  pricePerSeatAnnual?: number;
  seats?: number;
  flatAnnualFee?: number;
  /** One-time cost in year 1 (setup, onboarding, training). */
  implementationCost: number;
}

export interface DealInputs {
  time?: TimeSavedInput;
  costAvoided?: CostAvoidedInput;
  revenue?: RevenueInput;
  offer: Offer;
  /** Years to model. Default 3. */
  horizonYears?: number;
}

export type ScenarioName = "conservative" | "expected" | "aggressive";

export interface Scenario {
  name: ScenarioName;
  /** Share of saved time that turns into productive work (0..1). */
  realization: number;
  /** Share of seats/users that actually use the tool (0..1). */
  adoption: number;
  /** Extra cost risk, e.g. 0.15 = costs +15%. */
  costUplift: number;
  includeRevenue: boolean;
}

export interface BenefitBreakdown {
  time: number;
  costAvoided: number;
  revenue: number;
  total: number;
}

export interface ScenarioResult {
  scenario: ScenarioName;
  annualBenefit: BenefitBreakdown;
  annualSubscription: number;
  year1Cost: number;
  totalCost: number; // over the horizon
  totalBenefit: number; // over the horizon
  netValue: number; // totalBenefit - totalCost
  roi: number; // netValue / totalCost (1.0 = 100%)
  /** Months until year-1 cost is paid back. null = never (no benefit). */
  paybackMonths: number | null;
}

export interface BusinessCaseResult {
  horizonYears: number;
  /** Gross annual value of time saved before realization/adoption haircuts. */
  grossTimeValue: number;
  scenarios: Record<ScenarioName, ScenarioResult>;
  /** Monthly cost of doing nothing = expected-case annual benefit / 12. */
  costOfInactionMonthly: number;
}
