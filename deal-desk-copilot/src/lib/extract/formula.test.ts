import { describe, expect, it } from "vitest";
import { evaluate, groundingProblem, numbersInQuote } from "./formula";

describe("evaluate", () => {
  it("does arithmetic with precedence and parentheses", () => {
    expect(evaluate("1.5 * 5").value).toBe(7.5);
    expect(evaluate("2 * 55000").value).toBe(110_000);
    expect(evaluate("(10 - 4) * 52 / 12").value).toBeCloseTo(26, 6);
    expect(evaluate("1 + 2 * 3").value).toBe(7);
    expect(evaluate("24000 * 0.5").operands).toEqual([24000, 0.5]);
  });

  it("rejects anything that isn't plain arithmetic", () => {
    for (const bad of ["process.exit()", "2 ** 3", "Math.max(1,2)", "1 +", "(1", "1 / 0", "", "1e9", "$5"]) {
      expect(() => evaluate(bad), bad).toThrow();
    }
  });
});

describe("numbersInQuote", () => {
  it("reads digits, currency, commas, and percents", () => {
    expect(numbersInQuote("Base is around $75,000.")).toContain(75_000);
    expect(numbersInQuote("Maybe 40% of it.")).toEqual(expect.arrayContaining([40, 0.4]));
    expect(numbersInQuote("about $55k each")).toContain(55_000);
  });

  it("reads exact number words but not vague ones", () => {
    expect(numbersInQuote("an hour and a half a day")).toContain(1.5);
    expect(numbersInQuote("two and a half days")).toContain(2.5);
    expect(numbersInQuote("cut that in half")).toContain(0.5);
    expect(numbersInQuote("a couple more deals a quarter")).toEqual([]);
    expect(numbersInQuote("A few hours a week")).toEqual([]);
    expect(numbersInQuote("this could double our pipeline")).toEqual([]);
  });
});

describe("groundingProblem", () => {
  it("accepts numbers from the quote plus calendar constants", () => {
    expect(groundingProblem([1.5, 5], "an hour and a half a day per rep")).toBeNull();
    expect(groundingProblem([2, 55000], "hire 2 more agents at about $55,000 each")).toBeNull();
  });

  it("rejects numbers the quote doesn't state", () => {
    expect(groundingProblem([2, 4], "a couple more deals a quarter")).toMatch(/2, 4/);
  });

  it("rejects formulas built only from constants", () => {
    expect(groundingProblem([5], "A few hours a week, maybe.")).toMatch(/no number from the quote/);
  });
});
