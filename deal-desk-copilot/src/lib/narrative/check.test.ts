import { describe, expect, it } from "vitest";
import { checkNarrative, renderNarrative } from "./check";
import type { TokenMap } from "./tokens";

const TOKENS: TokenMap = {
  "conservative.payback": { value: "10.7 months", meaning: "payback" },
  "conservative.roi": { value: "28%", meaning: "roi" },
  "input.time.users": { value: "6", meaning: "people", quote: "The team is 6 accountants" },
};

const section = (body: string, heading = "Decision") => [{ heading, body }];

describe("checkNarrative", () => {
  it("passes prose that uses only placeholders", () => {
    expect(checkNarrative(section("Pays back in {{conservative.payback}} with {{ conservative.roi }} ROI."), TOKENS)).toEqual([]);
  });

  it("allows ordinary words that contain number-like text", () => {
    expect(checkNarrative(section("A one-page case. No one has to take it on faith; the team behind it agreed."), TOKENS)).toEqual([]);
  });

  it.each([
    ["Pays back in 10.7 months.", /writes "10.7"/],
    ["Saves about $56K a year.", /writes "\$56K"/],
    ["A 3x return.", /writes "3x"/],
    ["Live by Q4.", /writes "Q4"/],
  ])("rejects a number written directly: %s", (body, problem) => {
    expect(checkNarrative(section(body), TOKENS).join(" ")).toMatch(problem);
  });

  it.each(["Pays back in twelve months.", "It could double the pipeline.", "Saves half the time.", "Forty percent faster."])(
    "rejects a spelled-out number: %s",
    (body) => {
      expect(checkNarrative(section(body), TOKENS).join(" ")).toMatch(/number word/);
    },
  );

  it("rejects unknown and malformed placeholders", () => {
    expect(checkNarrative(section("ROI is {{aggressive.roi}}."), TOKENS).join(" ")).toMatch(/not an allowed placeholder/);
    expect(checkNarrative(section("ROI is {{conservative.roi}."), TOKENS).join(" ")).toMatch(/malformed/);
    expect(checkNarrative(section("ROI is {{toString}}."), TOKENS).join(" ")).toMatch(/not an allowed placeholder/);
  });

  it("checks headings too, and rejects empty output", () => {
    expect(checkNarrative(section("Fine.", "Payback in 10 months"), TOKENS)).not.toEqual([]);
    expect(checkNarrative(section("   "), TOKENS).join(" ")).toMatch(/empty/);
    expect(checkNarrative([], TOKENS).join(" ")).toMatch(/no sections/);
  });
});

describe("renderNarrative", () => {
  it("fills every placeholder with the code-computed value", () => {
    const { sections, markdown } = renderNarrative(
      section("Pays back in {{conservative.payback}}; the buyer has {{input.time.users}} accountants."),
      TOKENS,
    );
    expect(markdown).toBe("## Decision\n\nPays back in 10.7 months; the buyer has 6 accountants.\n");
    expect(sections[0].parts).toContainEqual({
      token: "input.time.users",
      value: "6",
      meaning: "people",
      quote: "The team is 6 accountants",
    });
  });
});
