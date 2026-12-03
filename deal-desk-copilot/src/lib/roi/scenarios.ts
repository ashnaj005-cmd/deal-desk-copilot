import type { Scenario, ScenarioName } from "./types";

/**
 * Scenario defaults, each tied to a published source (see the Phase 0 spec).
 *
 * - 50% realization: Nucleus Research credits 30 minutes per hour saved.
 * - 75% realization: Forrester TEI productivity recapture.
 * - 55% adoption: close to the 54% of SaaS licenses the average company uses (Zylo 2026).
 * - 90% adoption: the industry utilization target (Zylo).
 * - +15% costs: Forrester TEI cost risk adjustment.
 */
export const DEFAULT_SCENARIOS: Record<ScenarioName, Scenario> = {
  conservative: {
    name: "conservative",
    realization: 0.5,
    adoption: 0.55,
    costUplift: 0.15,
    includeRevenue: false,
  },
  expected: {
    name: "expected",
    realization: 0.75,
    adoption: 0.75,
    costUplift: 0,
    includeRevenue: true,
  },
  aggressive: {
    name: "aggressive",
    realization: 0.9,
    adoption: 0.9,
    costUplift: 0,
    includeRevenue: true,
  },
};

export const SCENARIO_ORDER: ScenarioName[] = [
  "conservative",
  "expected",
  "aggressive",
];

/** Defaults applied when the seller doesn't override them. */
export const DEFAULTS = {
  workingWeeksPerYear: 48,
  loadFactor: 1.3,
  hoursPerYear: 2080,
  horizonYears: 3,
  /** Flag the case if conservative payback exceeds this many months. */
  paybackFlagMonths: 12,
  /** Sensitivity swing applied to each input (+/-). */
  sensitivitySwing: 0.25,
} as const;
