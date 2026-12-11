import { readFileSync } from "node:fs";
import path from "node:path";
import { ANSWER_KEYS } from "../../fixtures/answer-keys";
import { Copilot } from "@/components/Copilot";

/** Phase 2: paste notes -> AI extraction -> seller confirms -> business case -> narrative. */
export default function Home() {
  const samples = ANSWER_KEYS.map((k) => {
    const text = readFileSync(path.join(process.cwd(), "fixtures/transcripts", k.transcript), "utf8");
    const title = text.match(/^# Discovery call: (.+)$/m)?.[1] ?? k.id;
    return { id: k.id, title, text };
  });

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-12">
      <p className="text-sm font-medium uppercase tracking-wide text-neutral-500">Deal Desk Copilot</p>
      <h1 className="mt-2 text-3xl font-semibold">Discovery notes in, a CFO-ready business case out</h1>
      <p className="mt-3 max-w-2xl text-neutral-600 dark:text-neutral-400">
        The AI pulls the numbers out of your notes with the exact quote each came from. You confirm every
        one. The code does the math, and checks that every number in the CFO narrative is in the table.
      </p>
      <Copilot samples={samples} />
    </main>
  );
}
