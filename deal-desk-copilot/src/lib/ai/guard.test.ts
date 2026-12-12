import { describe, expect, it } from "vitest";
import { clientIp, configFromEnv, Guard, type GuardConfig } from "./guard";

const req = (ip = "1.1.1.1", code?: string) =>
  new Request("http://x/api", {
    method: "POST",
    headers: { "x-forwarded-for": `${ip}, 10.0.0.1`, ...(code ? { "x-access-code": code } : {}) },
  });

const make = (cfg: Partial<GuardConfig>) => new Guard(() => ({ perHour: 3, perDay: 100, ...cfg }));

describe("Guard", () => {
  it("lets calls through up to the hourly limit, then returns 429 with retry-after", () => {
    const g = make({});
    const t = 1_000_000;
    expect([g.check(req(), t), g.check(req(), t), g.check(req(), t)]).toEqual([null, null, null]);
    const blocked = g.check(req(), t + 60_000)!;
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBe(3540);
  });

  it("limits each visitor separately", () => {
    const g = make({ perHour: 1 });
    expect(g.check(req("1.1.1.1"))).toBeNull();
    expect(g.check(req("2.2.2.2"))).toBeNull();
    expect(g.check(req("1.1.1.1"))?.status).toBe(429);
  });

  it("frees the slot after an hour", () => {
    const g = make({ perHour: 1 });
    expect(g.check(req(), 0)).toBeNull();
    expect(g.check(req(), 60 * 60 * 1000 + 1)).toBeNull();
  });

  it("enforces the daily cap across visitors", () => {
    const g = make({ perHour: 10, perDay: 2 });
    g.check(req("a"));
    g.check(req("b"));
    expect(g.check(req("c"))?.status).toBe(429);
  });

  it("requires the access code when one is set, without counting rejected calls", async () => {
    const g = make({ accessCode: "harbor", perHour: 1 });
    const res = g.check(req("1.1.1.1", "wrong"))!;
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe("access_code_required");
    expect(g.check(req("1.1.1.1"))?.status).toBe(401);
    expect(g.check(req("1.1.1.1", "harbor"))).toBeNull();
  });
});

describe("config", () => {
  it("reads env with safe defaults", () => {
    expect(configFromEnv({})).toEqual({ accessCode: undefined, perHour: 30, perDay: 300 });
    expect(configFromEnv({ DEAL_DESK_RATE_LIMIT: "5", DEAL_DESK_DAILY_CAP: "x", DEAL_DESK_ACCESS_CODE: " k " })).toEqual({
      accessCode: "k",
      perHour: 5,
      perDay: 300,
    });
  });

  it("takes the first forwarded IP", () => {
    expect(clientIp(req("9.9.9.9"))).toBe("9.9.9.9");
  });
});
