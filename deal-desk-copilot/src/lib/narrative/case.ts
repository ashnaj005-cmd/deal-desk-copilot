import { buildBusinessCase, sensitivity, toDealInputs, type Assumption, type Driver } from "../roi";
import { buildResultsTable, type TableRow } from "./results-table";

/**
 * Runs a confirmed assumptions table through the engine.
 * toDealInputs() is the only way in, so its guardrails throw on any
 * missing, unconfirmed, or unsourced row.
 */
export function runCase(assumptions: Assumption[], drivers: Driver[]) {
  const inputs = toDealInputs(assumptions, drivers);
  const result = buildBusinessCase(inputs);
  const sens = sensitivity(inputs);
  const table: TableRow[] = buildResultsTable(assumptions, drivers, result, sens);
  return { inputs, result, sens, table };
}
