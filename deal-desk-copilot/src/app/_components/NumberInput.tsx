"use client";

import { useState } from "react";

/** A number field where empty means null (missing), never 0. */
export function NumberInput({
  value,
  onChange,
  className = "",
  ...rest
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  className?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  // Keep the raw text so partial input like "1." isn't rewritten mid-typing.
  const [text, setText] = useState(value === null ? "" : String(value));
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    if (value !== (text.trim() === "" ? null : Number(text))) setText(value === null ? "" : String(value));
  }

  return (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      step="any"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = e.target.value.trim() === "" ? null : Number(e.target.value);
        onChange(n === null || Number.isFinite(n) ? n : null);
      }}
      className={`w-full rounded-md border border-neutral-300 bg-transparent px-2 py-1.5 tabular-nums dark:border-neutral-700 ${className}`}
      {...rest}
    />
  );
}
