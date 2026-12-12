"use client";

import { useState } from "react";
import { Markdown } from "./Markdown";
import { Badge, Button, Callout, Card } from "./ui";

export interface NarrativeData {
  narrative: string;
  check: { ok: boolean; unsupported: string[] };
  attempts: number;
}

export interface ObjectionsData {
  objections: { objection: string; whyTheyAsk: string; response: string; evidence: string[] }[];
  dropped: number;
}

export function NarrativeCard({
  data,
  busy,
  disabled,
  onWrite,
}: {
  data: NarrativeData | null;
  busy: boolean;
  disabled: boolean;
  onWrite: () => void;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <Card
      id="narrative"
      title="CFO narrative"
      aside={data ? (data.check.ok ? <Badge tone="good">✓ Every number checked against the table</Badge> : <Badge tone="bad">Do not send</Badge>) : undefined}
    >
      {!data ? (
        <Empty
          text="A one-page story a CFO can check: conservative case first, every figure traceable to the table."
          action={
            <Button onClick={onWrite} loading={busy} disabled={disabled}>
              {busy ? "Writing…" : "Write narrative"}
            </Button>
          }
        />
      ) : (
        <>
          {!data.check.ok && (
            <div className="mb-4">
              <Callout tone="bad" title="These numbers are not in the business case table">
                {data.check.unsupported.join(", ")}. Rewrite it before sharing.
              </Callout>
            </div>
          )}
          <div className="max-w-3xl">
            <Markdown text={data.narrative} />
          </div>
          <div className="mt-5 flex gap-2 border-t border-line pt-4">
            <Button variant="secondary" onClick={onWrite} loading={busy} disabled={disabled}>
              Rewrite
            </Button>
            <Button
              variant="ghost"
              onClick={async () => {
                await navigator.clipboard.writeText(data.narrative);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? "Copied" : "Copy text"}
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}

export function ObjectionsCard({
  data,
  busy,
  disabled,
  onPrepare,
}: {
  data: ObjectionsData | null;
  busy: boolean;
  disabled: boolean;
  onPrepare: () => void;
}) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <Card
      id="objections"
      title="CFO objection prep"
      aside={data ? `${data.objections.length} likely questions` : undefined}
    >
      {!data ? (
        <Empty
          text="The questions this CFO will most likely ask, aimed at the weak spots in the stress test, with answers you can give."
          action={
            <Button onClick={onPrepare} loading={busy} disabled={disabled}>
              {busy ? "Preparing…" : "Prepare objections"}
            </Button>
          }
        />
      ) : (
        <>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {data.objections.map((o, i) => (
              <li key={i}>
                <button
                  onClick={() => setOpen(open === i ? null : i)}
                  aria-expanded={open === i}
                  className="flex w-full items-start justify-between gap-4 px-4 py-3.5 text-left hover:bg-canvas"
                >
                  <span className="font-medium text-ink">&ldquo;{o.objection}&rdquo;</span>
                  <span className="mt-0.5 text-muted">{open === i ? "−" : "+"}</span>
                </button>
                {open === i && (
                  <div className="space-y-3 px-4 pb-4 text-sm leading-6">
                    <p className="text-muted">
                      <span className="font-medium text-ink-2">Why they ask: </span>
                      {o.whyTheyAsk}
                    </p>
                    <p className="rounded-lg bg-accent-soft/60 p-3 text-ink">{o.response}</p>
                    {o.evidence.length > 0 && (
                      <p className="text-xs text-muted">
                        <span className="font-medium">Based on:</span> {o.evidence.slice(0, 3).join(" · ")}
                        {o.evidence.length > 3 && ` +${o.evidence.length - 3} more`}
                      </p>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {data.dropped > 0 && (
            <p className="mt-3 text-xs text-muted">
              {data.dropped} more {data.dropped === 1 ? "answer was" : "answers were"} dropped for using numbers that
              aren&apos;t in the table.
            </p>
          )}
          <div className="mt-4">
            <Button variant="secondary" onClick={onPrepare} loading={busy} disabled={disabled}>
              Regenerate
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}

export function ExportCard({
  ready,
  reason,
  onMarkdown,
  onPdf,
}: {
  ready: boolean;
  reason: string;
  onMarkdown: () => void;
  onPdf: () => void;
}) {
  return (
    <Card id="export" title="Export">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-xl text-sm text-muted">
          {ready
            ? "A printable business case: KPIs, narrative, scenarios, every assumption with its source, the stress test, and the CFO questions you prepared."
            : reason}
        </p>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onMarkdown} disabled={!ready}>
            Download Markdown
          </Button>
          <Button onClick={onPdf} disabled={!ready}>
            Save as PDF
          </Button>
        </div>
      </div>
    </Card>
  );
}

function Empty({ text, action }: { text: string; action: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <p className="max-w-xl text-sm text-muted">{text}</p>
      {action}
    </div>
  );
}
