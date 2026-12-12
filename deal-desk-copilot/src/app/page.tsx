import { readFileSync } from "node:fs";
import path from "node:path";
import { ANSWER_KEYS } from "../../fixtures/answer-keys";
import { Copilot } from "@/components/Copilot";

/** Paste notes -> AI extraction -> seller confirms -> case -> narrative, objections, export. */
export default function Home() {
  const samples = ANSWER_KEYS.map((k) => {
    const text = readFileSync(path.join(process.cwd(), "fixtures/transcripts", k.transcript), "utf8");
    const title = text.match(/^# Discovery call: (.+)$/m)?.[1] ?? k.id;
    return { id: k.id, title, text };
  });

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-10 print:max-w-none print:p-0">
      <Copilot samples={samples} />
    </main>
  );
}
