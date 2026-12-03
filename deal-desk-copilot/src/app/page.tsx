import Link from "next/link";
import { DealDesk } from "./_components/DealDesk";
import { loadSamples } from "./samples";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <p className="text-sm font-medium uppercase tracking-wide text-neutral-500">Deal Desk Copilot</p>
      <h1 className="mt-2 text-3xl font-semibold">Discovery notes in, a business case out</h1>
      <p className="mt-3 max-w-2xl text-neutral-600 dark:text-neutral-400">
        Paste your notes. Claude pulls out each number along with the exact quote it came from. You confirm
        every row, and then the ROI engine does the math. Claude never calculates anything or fills in a
        number the buyer didn&apos;t say.{" "}
        <Link href="/preview" className="underline underline-offset-2">
          Engine preview
        </Link>
      </p>
      <DealDesk samples={loadSamples()} />
    </main>
  );
}
