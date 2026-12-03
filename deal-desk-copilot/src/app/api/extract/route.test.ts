import { beforeEach, describe, expect, it, vi } from "vitest";
import { CANNED_RESPONSES } from "../../../../fixtures/extraction-responses";

const parse = vi.fn();

vi.mock("@/lib/extract/client", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/extract/client")>();
  return {
    ...real,
    getClient: () => {
      if (process.env.TEST_NO_KEY) throw new real.MissingApiKeyError();
      return { beta: { messages: { parse } } };
    },
  };
});

const { POST } = await import("./route");

const post = (body: unknown) =>
  POST(new Request("http://localhost/api/extract", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  parse.mockReset();
  delete process.env.TEST_NO_KEY;
});

describe("POST /api/extract", () => {
  it("returns verified rows", async () => {
    parse.mockResolvedValue({ stop_reason: "end_turn", parsed_output: CANNED_RESPONSES["messy-call"] });
    const res = await post({ notes: "Our average contract value is about $40,000.", drivers: ["revenue"] });
    expect(res.status).toBe(200);
    const json = await res.json();
    const acv = json.rows.find((r: { key: string }) => r.key === "revenue.averageContractValue");
    expect(acv).toMatchObject({ value: 40_000, source: "quote", confirmed: false });
    // Quotes from the canned output that aren't in these notes are dropped.
    expect(json.offerFromNotes).toEqual([]);
  });

  it.each([
    [{ notes: "", drivers: ["time"] }, /Paste your discovery notes/],
    [{ notes: "x", drivers: [] }, /at least one value driver/],
    [{ notes: "x", drivers: ["time", "time"] }, /once/],
    [{ notes: "x", drivers: ["vibes"] }, /./],
    [{ notes: "x".repeat(50_001), drivers: ["time"] }, /too long/],
  ])("rejects bad input %#", async (body, message) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(message);
    expect(parse).not.toHaveBeenCalled();
  });

  it("rejects a non-JSON body", async () => {
    const res = await POST(new Request("http://localhost/api/extract", { method: "POST", body: "notes" }));
    expect(res.status).toBe(400);
  });

  it("explains a missing API key", async () => {
    process.env.TEST_NO_KEY = "1";
    const res = await post({ notes: "x", drivers: ["time"] });
    expect(res.status).toBe(500);
    expect((await res.json()).error).toMatch(/ANTHROPIC_API_KEY/);
  });

  it("explains a refusal", async () => {
    parse.mockResolvedValue({ stop_reason: "refusal", parsed_output: null });
    const res = await post({ notes: "x", drivers: ["time"] });
    expect(res.status).toBe(502);
    expect((await res.json()).error).toMatch(/declined/);
  });
});
