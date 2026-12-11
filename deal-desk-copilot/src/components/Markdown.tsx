import { Fragment, type ReactNode } from "react";

/** Inline **bold** only; everything else renders as plain text (no HTML injection). */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>,
  );
}

/** Minimal renderer for the narrative format: ### headings, - bullets, paragraphs. */
export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) {
      blocks.push(
        <ul key={blocks.length} className="mt-2 list-disc space-y-1 pl-5">
          {bullets.map((b, i) => <li key={i}>{inline(b)}</li>)}
        </ul>,
      );
      bullets = [];
    }
  };
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (/^[-*] /.test(t)) {
      bullets.push(t.slice(2));
      continue;
    }
    flush();
    if (!t) continue;
    const h = t.match(/^#{1,4} (.+)/);
    if (h) blocks.push(<h3 key={blocks.length} className="mt-4 font-semibold">{inline(h[1])}</h3>);
    else blocks.push(<p key={blocks.length} className="mt-2">{inline(t)}</p>);
  }
  flush();
  return <div className="text-sm leading-6">{blocks}</div>;
}
