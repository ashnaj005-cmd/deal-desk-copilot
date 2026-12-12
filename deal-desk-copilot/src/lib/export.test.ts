import { describe, expect, it } from "vitest";
import { ANSWER_KEYS } from "../../fixtures/answer-keys";
import { checkObjections } from "./ai/objections";
import { buildFacts, checkNarrative } from "./ai/facts";
import { buildMarkdown, exportFileName } from "./export";
import { buildBusinessCase, sensitivity, toDealInputs } from "./roi";

const key = ANSWER_KEYS.find((k) => k.id === "finance-close")!;
const inputs = toDealInputs(key.assumptions, key.drivers);
const result = buildBusinessCase(inputs);
const sens = sensitivity(inputs);
const facts = buildFacts(key.assumptions, result, sens);

describe("buildMarkdown", () => {
  const md = buildMarkdown({
    dealName: "Closewise x Pinecrest",
    date: "2026-12-12",
    assumptions: key.assumptions,
    result,
    sens,
    narrative: "**Headline** — test.",
    objections: [{ objection: "Is 6 hours real?", response: "It came from your controller." }],
  });

  it("has every section", () => {
    for (const h of ["# Business case: Closewise x Pinecrest", "## Scenarios", "## Assumptions", "## Stress test", "## Likely CFO questions"]) {
      expect(md).toContain(h);
    }
  });

  it("cites the buyer's quote as the source of each quoted input", () => {
    expect(md).toContain('Buyer: "We pay $18,000 a year for a reconciliation add-on"');
  });

  it("reports the flagged stress test for this deal", () => {
    expect(md).toContain("Flagged: moving one input ±25% can push conservative payback to 12.9 months.");
  });

  it("contains only numbers that are on the fact sheet (outside the fixed method note)", () => {
    const body = md.split("\n---\n")[0].replace(/_Prepared .*_/, "").replace(/\| Scenario \|.*\n/, "");
    expect(checkNarrative(body, facts).unsupported).toEqual([]);
  });

  it("escapes pipes in table cells", () => {
    const withPipe = buildMarkdown({
      dealName: "X",
      date: "2026-12-12",
      assumptions: [{ ...key.assumptions[0], label: "A | B" }],
      result,
      sens,
    });
    expect(withPipe).toContain("A \\| B");
  });
});

describe("exportFileName", () => {
  it("slugs the deal name", () => {
    expect(exportFileName("Brieflane × Harborline Data", "md")).toBe("business-case-brieflane-harborline-data.md");
    expect(exportFileName("", "md")).toBe("business-case-deal.md");
  });
});

describe("buildFacts stress-test lines", () => {
  it("names the input in plain language for objection prep", () => {
    expect(facts.some((f) => f.label === "Conservative payback if Hours saved per accountant per week is 25% lower")).toBe(true);
  });
});

describe("checkObjections", () => {
  it("flags a response with an invented number and drops unknown evidence labels", () => {
    const [o] = checkObjections(
      [{ objection: "Why trust this?", whyTheyAsk: "Risk.", response: "Payback could be 31 months.", evidence: ["Horizon", "Made up"] }],
      facts,
    );
    expect(o.check.ok).toBe(false);
    expect(o.check.unsupported).toEqual(["31"]);
    expect(o.evidence).toEqual(["Horizon"]);
  });
});
