"use client";

import type { ExtractedAssumption } from "@/lib/ai/extraction";
import type { Driver } from "@/lib/roi";
import { Badge, Button, Callout, Card, cx } from "./ui";

export const DRIVER_LABELS: Record<Driver, string> = {
  time: "Time saved",
  costAvoided: "Cost avoided",
  revenue: "Revenue gained",
};

/** Short unit shown beside the input. */
function unitAffix(unit: string): { prefix?: string; suffix?: string } {
  const usd = unit.startsWith("USD");
  const map: Record<string, string> = {
    "USD/year": "/yr",
    "USD/seat/year": "/seat/yr",
    "USD one-time": "once",
    USD: "",
    "hours/week": "hrs/wk",
    "deals/year": "/yr",
    share: "%",
  };
  return { prefix: usd ? "$" : undefined, suffix: map[unit] ?? unit };
}

export function AssumptionsCard({
  rows,
  drivers,
  vagueClaims,
  problems,
  onToggleDriver,
  onEditValue,
  onConfirm,
  onConfirmAll,
}: {
  rows: ExtractedAssumption[];
  drivers: Driver[];
  vagueClaims: { quote: string; why: string }[];
  problems: string[];
  onToggleDriver: (d: Driver) => void;
  onEditValue: (r: ExtractedAssumption, raw: string) => void;
  onConfirm: (key: string, confirmed: boolean) => void;
  onConfirmAll: () => void;
}) {
  const confirmed = rows.filter((r) => r.confirmed).length;
  const confirmable = rows.filter((r) => r.value !== null && !r.confirmed).length;
  // Unconfirmed rows already show as empty checkboxes; the callout lists real gaps only.
  const gaps = problems.filter((p) => !p.endsWith("has not been confirmed."));
  const emptyDrivers = drivers.filter((d) => !rows.some((r) => r.key.startsWith(`${d}.`) && r.value !== null));

  return (
    <Card id="confirm" title="Assumptions" aside={`${confirmed} of ${rows.length} confirmed`}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs font-medium uppercase tracking-wide text-muted">Value drivers</span>
        {(Object.keys(DRIVER_LABELS) as Driver[]).map((d) => {
          const on = drivers.includes(d);
          return (
            <button
              key={d}
              onClick={() => onToggleDriver(d)}
              aria-pressed={on}
              className={cx(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                on ? "border-accent-line bg-accent-soft text-accent" : "border-line text-muted hover:border-line-strong",
              )}
            >
              {on ? "✓ " : "+ "}
              {DRIVER_LABELS[d]}
            </button>
          );
        })}
      </div>

      <div className="-mx-2 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-[11px] uppercase tracking-wider text-muted">
              <th className="px-2 pb-2 font-medium">Assumption</th>
              <th className="px-2 pb-2 font-medium">Value</th>
              <th className="px-2 pb-2 font-medium">Source</th>
              <th className="px-2 pb-2 text-right font-medium">OK</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const { prefix, suffix } = unitAffix(r.unit);
              const missing = r.value === null;
              return (
                <tr key={r.key} className="border-t border-line align-top">
                  <td className="w-[28%] px-2 py-3">
                    <div className="font-medium text-ink">{r.label}</div>
                    <div className="mt-0.5 text-xs text-muted">{r.key}</div>
                  </td>
                  <td className="w-[24%] px-2 py-3">
                    <label
                      className={cx(
                        "flex w-36 items-center gap-1 rounded-lg border bg-white px-2.5 py-1.5 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent-soft",
                        missing ? "border-warn/50 bg-warn-soft" : "border-line-strong",
                      )}
                    >
                      {prefix && <span className="text-muted">{prefix}</span>}
                      <input
                        type="number"
                        step="any"
                        aria-label={`${r.label} value`}
                        placeholder="—"
                        value={r.value === null ? "" : r.unit === "share" ? +(r.value * 100).toFixed(4) : r.value}
                        onChange={(e) => onEditValue(r, e.target.value)}
                        className="tabular w-full min-w-0 bg-transparent outline-none placeholder:text-warn"
                      />
                      {suffix && <span className="whitespace-nowrap text-xs text-muted">{suffix}</span>}
                    </label>
                    {r.conversion && <div className="mt-1.5 text-xs text-muted">Converted: {r.conversion}</div>}
                  </td>
                  <td className="px-2 py-3">
                    {r.quote ? (
                      <q className="block border-l-2 border-accent-line pl-2.5 text-ink-2">{r.quote}</q>
                    ) : !missing ? (
                      <Badge>Entered by you</Badge>
                    ) : null}
                    {missing && r.flag && <p className="text-[13px] leading-5 text-warn">{r.flag}</p>}
                  </td>
                  <td className="px-2 py-3 text-right">
                    <input
                      type="checkbox"
                      aria-label={`Confirm ${r.label}`}
                      checked={r.confirmed}
                      disabled={missing}
                      onChange={(e) => onConfirm(r.key, e.target.checked)}
                      className="mt-1 size-4 cursor-pointer accent-good disabled:cursor-not-allowed"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {confirmable > 0 && (
        <div className="mt-3 flex items-center justify-between rounded-xl bg-canvas px-4 py-3 text-sm">
          <span className="text-ink-2">Checked the quotes? Confirm every row that has a value.</span>
          <Button variant="secondary" onClick={onConfirmAll}>
            Confirm {confirmable}
          </Button>
        </div>
      )}

      <div className="mt-5 space-y-3">
        {gaps.length > 0 && (
          <Callout tone="warn" title="Blocked until these are fixed">
            {emptyDrivers.length > 0 && (
              <p className="mb-2">
                The notes have no numbers for {emptyDrivers.map((d) => DRIVER_LABELS[d]).join(" or ")}. Turn it off
                above, or get the numbers from the buyer.
              </p>
            )}
            <ul className="list-disc space-y-0.5 pl-5">
              {gaps.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </Callout>
        )}
        {vagueClaims.length > 0 && (
          <Callout tone="neutral" title="Heard on the call, kept out of the math">
            <ul className="space-y-2">
              {vagueClaims.map((c) => (
                <li key={c.quote}>
                  <q className="text-ink">{c.quote}</q> <span className="text-muted">— {c.why}</span>
                </li>
              ))}
            </ul>
          </Callout>
        )}
      </div>
    </Card>
  );
}
