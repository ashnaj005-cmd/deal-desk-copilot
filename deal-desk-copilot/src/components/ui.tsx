import type { ButtonHTMLAttributes, ReactNode } from "react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Card({
  id,
  title,
  aside,
  children,
  className,
}: {
  id?: string;
  title?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      className={cx("scroll-mt-6 rounded-2xl border border-line bg-white p-6 shadow-card", className)}
    >
      {(title || aside) && (
        <div className="mb-4 flex items-baseline justify-between gap-4">
          {title && <h2 className="text-[15px] font-semibold text-ink">{title}</h2>}
          {aside && <div className="text-xs text-muted">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

type Variant = "primary" | "secondary" | "ghost";

export function Button({
  variant = "primary",
  loading,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-45",
        variant === "primary" && "bg-accent text-white hover:bg-accent-hover",
        variant === "secondary" && "border border-line-strong bg-white text-ink hover:bg-canvas",
        variant === "ghost" && "px-2 text-accent hover:bg-accent-soft",
        className,
      )}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function Spinner() {
  return (
    <span
      aria-hidden
      className="inline-block size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent"
    />
  );
}

type Tone = "good" | "warn" | "bad" | "neutral" | "accent";

const TONES: Record<Tone, string> = {
  good: "bg-good-soft text-good",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
  neutral: "bg-canvas text-muted",
  accent: "bg-accent-soft text-accent",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", TONES[tone])}>
      {children}
    </span>
  );
}

export function Callout({ tone, title, children }: { tone: Tone; title?: ReactNode; children: ReactNode }) {
  return (
    <div className={cx("rounded-xl p-4 text-sm", TONES[tone])}>
      {title && <p className="mb-1.5 font-semibold">{title}</p>}
      <div className="text-ink-2">{children}</div>
    </div>
  );
}

export type StepState = "done" | "current" | "todo";

export function StepNav({ steps }: { steps: { id: string; label: string; state: StepState }[] }) {
  return (
    <nav aria-label="Progress" className="flex flex-wrap gap-1.5">
      {steps.map((s, i) => (
        <a
          key={s.id}
          href={s.state === "todo" ? undefined : `#${s.id}`}
          aria-current={s.state === "current" ? "step" : undefined}
          className={cx(
            "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
            s.state === "current" && "border-accent bg-accent text-white",
            s.state === "done" && "border-line bg-white text-ink-2 hover:border-line-strong",
            s.state === "todo" && "border-line bg-transparent text-muted/70",
          )}
        >
          {s.state === "done" ? "✓" : i + 1} {s.label}
        </a>
      ))}
    </nav>
  );
}

export { cx };
