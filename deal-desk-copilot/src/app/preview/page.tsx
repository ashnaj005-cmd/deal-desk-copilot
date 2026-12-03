import { ANSWER_KEYS } from "../../../fixtures/answer-keys";
import { formatMonths, formatPct, formatUsd } from "@/lib/format";
import {
  AssumptionError,
  buildBusinessCase,
  findProblems,
  SCENARIO_ORDER,
  sensitivity,
  toDealInputs,
} from "@/lib/roi";

/**
 * Phase 1 engine preview: runs every mock deal through the ROI engine.
 * Phase 2 replaces this with the paste-notes -> confirm -> business case flow.
 */
export default function Home() {
  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-12">
      <p className="text-sm font-medium uppercase tracking-wide text-neutral-500">
        Phase 1 · engine preview
      </p>
      <h1 className="mt-2 text-3xl font-semibold">Deal Desk Copilot</h1>
      <p className="mt-3 max-w-2xl text-neutral-600 dark:text-neutral-400">
        Discovery notes in, a CFO-ready business case out. The AI handles the words, the code
        handles the math, and the seller confirms every number. Below, the deterministic engine
        runs on five mock discovery calls.
      </p>

      <div className="mt-10 space-y-8">
        {ANSWER_KEYS.map((key) => {
          let body: React.ReactNode;
          try {
            const inputs = toDealInputs(key.assumptions, key.drivers);
            const result = buildBusinessCase(inputs);
            const sens = sensitivity(inputs);
            body = (
              <>
                <table className="mt-4 w-full text-left text-sm">
                  <thead className="text-neutral-500">
                    <tr>
                      <th className="py-1 font-medium">Scenario</th>
                      <th className="py-1 font-medium">Annual benefit</th>
                      <th className="py-1 font-medium">Payback</th>
                      <th className="py-1 font-medium">3-yr net value</th>
                      <th className="py-1 font-medium">3-yr ROI</th>
                    </tr>
                  </thead>
                  <tbody>
                    {SCENARIO_ORDER.map((name) => {
                      const s = result.scenarios[name];
                      return (
                        <tr key={name} className="border-t border-neutral-200 dark:border-neutral-800">
                          <td className="py-2 capitalize">{name}</td>
                          <td className="py-2">{formatUsd(s.annualBenefit.total)}</td>
                          <td className="py-2">{formatMonths(s.paybackMonths)}</td>
                          <td className="py-2">{formatUsd(s.netValue)}</td>
                          <td className="py-2">{formatPct(s.roi)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">
                  Cost of doing nothing: {formatUsd(result.costOfInactionMonthly)} a month.{" "}
                  {sens.flagged
                    ? `Flag: at ±25% on one input, conservative payback can reach ${formatMonths(sens.worstPaybackMonths)}.`
                    : `Holds up: worst conservative payback at ±25% is ${formatMonths(sens.worstPaybackMonths)}.`}
                </p>
              </>
            );
          } catch (err) {
            const problems =
              err instanceof AssumptionError ? err.problems : findProblems(key.assumptions, key.drivers);
            body = (
              <div className="mt-4 rounded-md bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
                <p className="font-medium">Blocked: the seller needs to fill these in first.</p>
                <ul className="mt-2 list-disc pl-5">
                  {problems.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </div>
            );
          }
          return (
            <section key={key.id} className="rounded-lg border border-neutral-200 p-5 dark:border-neutral-800">
              <h2 className="text-lg font-semibold">{key.id}</h2>
              <p className="text-sm text-neutral-500">fixtures/transcripts/{key.transcript}</p>
              {body}
            </section>
          );
        })}
      </div>
    </main>
  );
}
