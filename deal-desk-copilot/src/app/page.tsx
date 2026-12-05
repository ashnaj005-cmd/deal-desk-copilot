import { readFileSync } from "node:fs";
import path from "node:path";
import { ANSWER_KEYS } from "../../fixtures/answer-keys";
import { Workspace, type Sample } from "./workspace";

/** Mock discovery calls the seller can load with one click. */
function loadSamples(): Sample[] {
  return ANSWER_KEYS.map((k) => ({
    id: k.id,
    notes: readFileSync(path.join(process.cwd(), "fixtures/transcripts", k.transcript), "utf8"),
  }));
}

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-12">
      <p className="text-sm font-medium uppercase tracking-wide text-neutral-500">Phase 2</p>
      <h1 className="mt-2 text-3xl font-semibold">Deal Desk Copilot</h1>
      <p className="mt-3 max-w-2xl text-neutral-600 dark:text-neutral-400">
        Paste discovery notes. Claude pulls out the numbers with their quotes, you confirm every
        one, the engine does the math, and Claude writes the CFO narrative from the results. Code
        checks that every number in the narrative is in the table.
      </p>
      <Workspace samples={loadSamples()} />
    </main>
  );
}
