import { describe, expect, it } from "vitest";
import { ANSWER_KEYS } from "../../../fixtures/answer-keys";
import { buildBusinessCase, sensitivity, toDealInputs } from "../roi";
import { buildFacts, checkNarrative, numbersIn } from "./facts";

const key = ANSWER_KEYS.find((k) => k.id === "sdr-research")!;
const inputs = toDealInputs(key.assumptions, key.drivers);
const facts = buildFacts(key.assumptions, buildBusinessCase(inputs), sensitivity(inputs));
const fact = (label: RegExp) => facts.find((f) => label.test(f.label))!.value;

describe("numbersIn", () => {
  it("reads currency, percents, decimals, and K/M suffixes", () => {
    expect(numbersIn("$1,200 a seat, 201% ROI, 4.8 months, $154K, $1.2M").map((n) => n.value)).toEqual([
      1200, 201, 4.8, 154_000, 1_200_000,
    ]);
  });
});

describe("checkNarrative", () => {
  it("passes a narrative that only uses fact-sheet numbers", () => {
    const text = `Conservative payback is ${fact(/Conservative case: payback/)} with a ${fact(/Conservative case: 3-year ROI/)} 3-year ROI. Your 12 SDRs each save time.`;
    expect(checkNarrative(text, facts)).toEqual({ ok: true, unsupported: [] });
  });

  it("allows rounding a dollar fact to thousands", () => {
    const net = parseFloat(fact(/Conservative case: 3-year net value/).replace(/[$,]/g, ""));
    expect(checkNarrative(`Net value of $${Math.round(net / 1000)}K.`, facts).ok).toBe(true);
  });

  it("rejects a number the AI calculated or invented", () => {
    const r = checkNarrative("That is 97 hours a week back and a 7x return.", facts);
    expect(r.ok).toBe(false);
    expect(r.unsupported).toEqual(["97", "7"]);
  });

  it("rejects a payback rounded past tolerance", () => {
    expect(checkNarrative("Payback in about 5 months.", facts).ok).toBe(false);
  });
});
