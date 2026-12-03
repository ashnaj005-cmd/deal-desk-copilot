import { beforeEach, describe, expect, it, vi } from "vitest";
import { ANSWER_KEYS } from "../../../../fixtures/answer-keys";

const parse = vi.fn();
vi.mock("@/lib/extract/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/extract/client")>()),
  getClient: () => ({ beta: { messages: { parse } } }),
}));

const { POST } = await import("./route");

const post = (body: unknown) =>
  POST(new Request("http://localhost/api/narrative", { method: "POST", body: JSON.stringify(body) }));

const sdr = ANSWER_KEYS.find((k) => k.id === "sdr-research")!;
const SECTIONS = [{ heading: "Decision", body: "Pays back in {{conservative.payback}}." }];

beforeEach(() => parse.mockReset());

describe("POST /api/narrative", () => {
  it("returns the rendered narrative", async () => {
    parse.mockResolvedValue({ stop_reason: "end_turn", parsed_output: { sections: SECTIONS } });
    const res = await post({ rows: sdr.assumptions, drivers: sdr.drivers });
    expect(res.status).toBe(200);
    expect((await res.json()).markdown).toBe("## Decision\n\nPays back in 4.8 months.\n");
  });

  it("rejects an unconfirmed table", async () => {
    const rows = sdr.assumptions.map((r) => ({ ...r, confirmed: false }));
    const res = await post({ rows, drivers: sdr.drivers });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/not been confirmed/);
    expect(parse).not.toHaveBeenCalled();
  });

  it("rejects inputs the engine refuses", async () => {
    const rows = [
      ...sdr.assumptions,
      { key: "revenue.extraOpportunitiesPerYear", label: "Deals", value: 1, unit: "", source: "seller", confirmed: true },
      { key: "revenue.winRate", label: "Win rate", value: 20, unit: "", source: "seller", confirmed: true },
      { key: "revenue.averageContractValue", label: "ACV", value: 1, unit: "", source: "seller", confirmed: true },
    ];
    const res = await post({ rows, drivers: ["time", "revenue"] });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/winRate/);
  });

  it.each([
    [{ rows: [], drivers: ["time"] }],
    [{ rows: [{ key: "nope" }], drivers: ["time"] }],
    [{ rows: [...sdr.assumptions, sdr.assumptions[0]], drivers: ["time"] }],
  ])("rejects a malformed table %#", async (body) => {
    expect((await post(body)).status).toBe(400);
  });
});
