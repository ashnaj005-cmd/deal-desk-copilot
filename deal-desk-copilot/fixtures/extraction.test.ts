import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { extractAssumptions, ExtractionError, EXTRACTION_MODEL, type ExtractionClient } from "../src/lib/extract/extract";
import { KEY_META } from "../src/lib/extract/keys";
import { offerRows, type OfferForm } from "../src/lib/extract/offer";
import type { ExtractionOutput } from "../src/lib/extract/schema";
import { scoreExtraction } from "../src/lib/extract/score";
import type { ReviewRow } from "../src/lib/extract/verify";
import { buildBusinessCase, findProblems, toDealInputs } from "../src/lib/roi";
import { ANSWER_KEYS, type AnswerKey } from "./answer-keys";
import { CANNED_RESPONSES } from "./extraction-responses";

const transcript = (file: string) =>
  readFileSync(fileURLToPath(new URL(`./transcripts/${file}`, import.meta.url)), "utf8");

/** A stand-in for the SDK client: returns a canned structured output and records the request. */
function fakeClient(
  output: ExtractionOutput | null,
  stop_reason: string = "end_turn",
): { client: ExtractionClient; calls: Record<string, unknown>[] } {
  const calls: Record<string, unknown>[] = [];
  const client = {
    beta: {
      messages: {
        parse: async (params: Record<string, unknown>) => {
          calls.push(params);
          return { stop_reason, parsed_output: output, content: [] };
        },
      },
    },
  } as unknown as ExtractionClient;
  return { client, calls };
}

/** The offer as the seller would type it, from the answer key's offer rows. */
function offerFormFor(key: AnswerKey): OfferForm {
  const v = (k: string) => key.assumptions.find((a) => a.key === k)?.value ?? null;
  const implementationCost = v("offer.implementationCost");
  return v("offer.flatAnnualFee") !== null
    ? { pricing: "flat", flatAnnualFee: v("offer.flatAnnualFee"), implementationCost }
    : { pricing: "seat", pricePerSeatAnnual: v("offer.pricePerSeatAnnual"), seats: v("offer.seats"), implementationCost };
}

describe.each(ANSWER_KEYS)("mocked extraction: $id", (key) => {
  const notes = transcript(key.transcript);

  it("scores clean against the answer key", async () => {
    const { client, calls } = fakeClient(CANNED_RESPONSES[key.id]);
    const result = await extractAssumptions({ notes, drivers: key.drivers }, client);
    const report = scoreExtraction(result, key, notes);

    expect(report.checks.filter((c) => !c.pass), JSON.stringify(report.checks, null, 2)).toEqual([]);
    expect(report.valuesMatched).toBe(report.valuesTotal);

    // The request asks for the right model, structured output, and keys.
    const params = calls[0] as { model: string; output_config: { format: unknown }; messages: { content: string }[] };
    expect(params.model).toBe(EXTRACTION_MODEL);
    expect(params.output_config.format).toBeDefined();
    for (const k of key.drivers.flatMap((d) => Object.keys(KEY_META).filter((x) => x.startsWith(`${d}.`)))) {
      if (!k.match(/workingWeeks|loadFactor|hoursPerYear/)) expect(params.messages[0].content).toContain(k);
    }
  });

  it("blocks the engine until every row is confirmed", async () => {
    const { client } = fakeClient(CANNED_RESPONSES[key.id]);
    const { rows } = await extractAssumptions({ notes, drivers: key.drivers }, client);
    const table: ReviewRow[] = [...rows, ...offerRows(offerFormFor(key))];

    expect(() => toDealInputs(table, key.drivers)).toThrow();

    const confirmed = table.map((r) => ({ ...r, confirmed: r.value !== null }));
    if (key.expectedMissing.length === 0) {
      expect(findProblems(confirmed, key.drivers)).toEqual([]);
      const ours = buildBusinessCase(toDealInputs(confirmed, key.drivers)).scenarios.conservative;
      const expected = buildBusinessCase(toDealInputs(key.assumptions, key.drivers)).scenarios.conservative;
      expect(ours.paybackMonths!).toBeCloseTo(expected.paybackMonths!, 6);
      expect(ours.netValue).toBeCloseTo(expected.netValue, 2);
    } else {
      const problems = findProblems(confirmed, key.drivers);
      for (const k of key.expectedMissing) expect(problems).toContain(`${KEY_META[k].label} is missing.`);
      expect(() => toDealInputs(confirmed, key.drivers)).toThrow();
    }
  });
});

describe("the verifier catches the messy call's traps", () => {
  const key = ANSWER_KEYS.find((k) => k.id === "messy-call")!;
  const notes = transcript(key.transcript);

  it("explains each dropped value", async () => {
    const { client } = fakeClient(CANNED_RESPONSES["messy-call"]);
    const { rows } = await extractAssumptions({ notes, drivers: key.drivers }, client);
    const flag = (k: string) => rows.find((r) => r.key === k)?.flag;

    expect(flag("time.users")).toMatch(/word for word/);
    expect(flag("time.hoursSavedPerWeek")).toMatch(/doesn't state 3/);
    expect(flag("revenue.extraOpportunitiesPerYear")).toMatch(/doesn't state/);
    expect(flag("revenue.winRate")).toMatch(/equals 0\.3333, not 0\.25/);
    expect(flag("time.annualSalary")).toBe("Not stated in the notes.");
    expect(rows.find((r) => r.key === "revenue.averageContractValue")?.value).toBe(40_000);
  });

  it("the scorer fails an extraction that skips verification", () => {
    // Raw model output taken at face value, as a naive tool would.
    const naive = CANNED_RESPONSES["messy-call"].rows
      .filter((r) => r.value !== null)
      .map((r) => ({ ...KEY_META[r.key], key: r.key, value: r.value, quote: r.quote ?? undefined, source: "quote" as const, confirmed: false }));
    const report = scoreExtraction({ rows: naive, offerFromNotes: [] }, key, notes);

    expect(report.passed).toBe(false);
    const failed = report.checks.filter((c) => !c.pass).map((c) => c.name);
    expect(failed).toContain("missing time.hoursSavedPerWeek is flagged");
    expect(failed).toContain('"A few hours a week" not used');
    expect(failed).toContain('"double our pipeline" not used');
    expect(failed).toContain("quote time.users is verbatim");
  });
});

describe("model errors", () => {
  it("surfaces a refusal", async () => {
    const { client } = fakeClient(null, "refusal");
    await expect(extractAssumptions({ notes: "x", drivers: ["time"] }, client)).rejects.toThrow(ExtractionError);
  });

  it("surfaces an unparseable answer", async () => {
    const { client } = fakeClient(null);
    await expect(extractAssumptions({ notes: "x", drivers: ["time"] }, client)).rejects.toThrow(/expected format/);
  });
});
