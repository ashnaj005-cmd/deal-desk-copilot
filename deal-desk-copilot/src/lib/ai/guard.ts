/**
 * Spend protection for a public deployment. Every AI route calls guard()
 * before touching the Claude API.
 *
 * - Optional access code (DEAL_DESK_ACCESS_CODE): when set, requests must send
 *   it in the x-access-code header. This is the strong control.
 * - Per-visitor rate limit (DEAL_DESK_RATE_LIMIT AI calls per hour, default 30).
 * - Daily cap across all visitors (DEAL_DESK_DAILY_CAP, default 300).
 *
 * The counters live in memory, so on serverless they are per instance: a
 * speed bump, not a hard ceiling. Pair them with a spend limit on the
 * Anthropic workspace.
 */
import { timingSafeEqual } from "node:crypto";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export interface GuardConfig {
  accessCode?: string;
  perHour: number;
  perDay: number;
}

export function configFromEnv(env: Record<string, string | undefined> = process.env): GuardConfig {
  const int = (v: string | undefined, d: number) => {
    const n = Number.parseInt(v ?? "", 10);
    return Number.isFinite(n) && n > 0 ? n : d;
  };
  return {
    accessCode: env.DEAL_DESK_ACCESS_CODE?.trim() || undefined,
    perHour: int(env.DEAL_DESK_RATE_LIMIT, 30),
    perDay: int(env.DEAL_DESK_DAILY_CAP, 300),
  };
}

export function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  return fwd?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

function codeMatches(given: string | null, expected: string): boolean {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export class Guard {
  private perIp = new Map<string, number[]>();
  private day: number[] = [];

  constructor(private config: () => GuardConfig = configFromEnv) {}

  /** Returns an error Response to send, or null to proceed. Counts the call when it proceeds. */
  check(request: Request, now = Date.now()): Response | null {
    const cfg = this.config();
    if (cfg.accessCode && !codeMatches(request.headers.get("x-access-code"), cfg.accessCode)) {
      return Response.json(
        { error: "This demo needs an access code.", code: "access_code_required" },
        { status: 401 },
      );
    }

    this.day = this.day.filter((t) => now - t < DAY);
    if (this.day.length >= cfg.perDay) {
      return Response.json(
        { error: "The demo has hit its daily limit. Try again tomorrow." },
        { status: 429, headers: { "retry-after": "3600" } },
      );
    }

    const ip = clientIp(request);
    const recent = (this.perIp.get(ip) ?? []).filter((t) => now - t < HOUR);
    if (recent.length >= cfg.perHour) {
      const retry = Math.ceil((recent[0] + HOUR - now) / 1000);
      return Response.json(
        { error: `You've hit the demo limit. Try again in ${Math.ceil(retry / 60)} minutes.` },
        { status: 429, headers: { "retry-after": String(retry) } },
      );
    }

    recent.push(now);
    this.perIp.set(ip, recent);
    this.day.push(now);
    if (this.perIp.size > 10_000) this.prune(now);
    return null;
  }

  private prune(now: number) {
    for (const [ip, ts] of this.perIp) {
      if (!ts.some((t) => now - t < HOUR)) this.perIp.delete(ip);
    }
  }
}

/** One guard per server instance, shared by every AI route. */
export const guard = new Guard();
