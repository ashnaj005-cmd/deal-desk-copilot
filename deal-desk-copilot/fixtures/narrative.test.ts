import { describe, expect, it } from "vitest";
import type { ExtractionClient } from "../src/lib/extract/extract";
import { offerRows } from "../src/lib/extract/offer";
import type { ReviewRow } from "../src/lib/extract/verify";
import type { DraftSection } from "../src/lib/narrative/check";
import { NarrativeError, UnconfirmedTableError, writeNarrative } from "../src/lib/narrative/narrative";
import { buildTokens } from "../src/lib/narrative/tokens";
import { buildBusinessCase, sensitivity, toDealInputs } from "../src/lib/roi";
import { ANSWER_KEYS } from "./answer-keys";

const finance = ANSWER_KEYS.find((k) => k.id === "finance-close")!;
const ROWS: ReviewRow[] = finance.assumptions;

const CLEAN: DraftSection[] = [
  {
    heading: "Recommendation: approve on the conservative case",
    body: "Even counting only part of the time saved, Closewise pays back in {{conservative.payback}} and returns {{conservative.roi}} over {{horizonYears}} years ({{conservative.netValue}} net). The expected case pays back in {{expected.payback}}.",
  },
  {
    heading: "Where the value comes from",
    body: 'Your {{input.time.users}} accountants each get back about {{input.time.hoursSavedPerWeek}} hours a week ("Realistically about {{input.time.hoursSavedPerWeek}} hours a week per accountant."). Cancelling the reconciliation add-on saves {{input.costAvoided.toolsReplaced}} a year, and contractor spend drops by {{input.costAvoided.contractorSpendCut}}.',
  },
  {
    heading: "Risk",
    body: "This case is sensitive to price: moving one input by {{sensitivity.swing}} can stretch conservative payback to {{sensitivity.worstPayback}}, past the {{paybackBar}} bar. Validate the hours saved in a pilot before signing.",
  },
  {
    heading: "Next step",
    body: "Run a close-cycle pilot and review actual hours saved with the controller. Doing nothing costs about {{costOfInaction}} a month.",
  },
];

const DIRTY: DraftSection[] = [{ ...CLEAN[0], body: CLEAN[0].body + " That's roughly $56K a year." }, ...CLEAN.slice(1)];

function fakeClient(...outputs: (DraftSection[] | null)[]) {
  const calls: { messages: { content: string }[] }[] = [];
  const client = {
    beta: {
      messages: {
        parse: async (params: { messages: { content: string }[] }) => {
          calls.push(params);
          const sections = outputs[Math.min(calls.length - 1, outputs.length - 1)];
          return { stop_reason: "end_turn", parsed_output: sections ? { sections } : null, content: [] };
        },
      },
    },
  } as unknown as ExtractionClient;
  return { client, calls };
}

/** Every number-looking string in the text, normalized ("$56,730" -> "56730"). */
const numbersIn = (text: string) =>
  [...text.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, ""));

describe("CFO narrative (mocked)", () => {
  it("fills every number from the confirmed table", async () => {
    const { client, calls } = fakeClient(CLEAN);
    const out = await writeNarrative({ rows: ROWS, drivers: finance.drivers }, client);

    expect(out.attempts).toBe(1);
    expect(calls).toHaveLength(1);
    expect(out.markdown).toContain("pays back in 10.7 months and returns 28%");
    expect(out.markdown).toContain("12.9 months, past the 12 months bar");

    // Every number in the final text appears in a value the engine computed or the seller confirmed.
    const deal = toDealInputs(ROWS, finance.drivers);
    const tokens = buildTokens(buildBusinessCase(deal), sensitivity(deal), ROWS);
    const allowed = new Set(Object.values(tokens).flatMap((t) => numbersIn(t.value)));
    const stray = numbersIn(out.markdown).filter((n) => !allowed.has(n));
    expect(stray).toEqual([]);
  });

  it("sends the placeholder list and the stress-test verdict to the model", async () => {
    const { client, calls } = fakeClient(CLEAN);
    await writeNarrative({ rows: ROWS, drivers: finance.drivers }, client);
    const prompt = calls[0].messages[0].content;
    expect(prompt).toContain("{{conservative.payback}} = 10.7 months");
    expect(prompt).toContain('Buyer said: "The team is 6 accountants"');
    expect(prompt).toContain("Stress test: FLAGGED");
  });

  it("retries once when the draft writes its own number, then passes", async () => {
    const { client, calls } = fakeClient(DIRTY, CLEAN);
    const out = await writeNarrative({ rows: ROWS, drivers: finance.drivers }, client);
    expect(out.attempts).toBe(2);
    const retryPrompt = calls[1].messages[0].content;
    expect(retryPrompt).toContain("<rejected_draft>");
    expect(retryPrompt).toMatch(/writes "\$56K" directly/);
    expect(out.markdown).not.toContain("56K");
  });

  it("blocks the narrative if the retry still has stray numbers", async () => {
    const { client, calls } = fakeClient(DIRTY, DIRTY);
    await expect(writeNarrative({ rows: ROWS, drivers: finance.drivers }, client)).rejects.toThrow(NarrativeError);
    expect(calls).toHaveLength(2);
  });

  it("refuses an unconfirmed table before calling the model", async () => {
    const { client, calls } = fakeClient(CLEAN);
    const rows = ROWS.map((r, i) => (i === 0 ? { ...r, confirmed: false } : r));
    await expect(writeNarrative({ rows, drivers: finance.drivers }, client)).rejects.toThrow(UnconfirmedTableError);
    expect(calls).toHaveLength(0);
  });

  it("works from seller-entered offer rows", async () => {
    const rows = [
      ...ROWS.filter((r) => !r.key.startsWith("offer.")),
      ...offerRows({ pricing: "flat", flatAnnualFee: 36_000, implementationCost: 8000 }),
    ];
    const { client } = fakeClient(CLEAN);
    const out = await writeNarrative({ rows, drivers: finance.drivers }, client);
    expect(out.markdown).toContain("10.7 months");
  });
});
