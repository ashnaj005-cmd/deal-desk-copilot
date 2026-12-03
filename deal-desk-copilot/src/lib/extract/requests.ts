import { z } from "zod";
import { KEY_META } from "./keys";
import type { AssumptionKey } from "../roi/assumptions";

export const MAX_NOTES_CHARS = 50_000;

export const DriversSchema = z
  .array(z.enum(["time", "costAvoided", "revenue"]))
  .min(1, "Pick at least one value driver.")
  .max(3)
  .refine((d) => new Set(d).size === d.length, "Each value driver can be picked once.");

export const ExtractRequestSchema = z.object({
  notes: z.string().trim().min(1, "Paste your discovery notes first.").max(MAX_NOTES_CHARS, "Notes are too long."),
  drivers: DriversSchema,
});

const KEYS = Object.keys(KEY_META) as [AssumptionKey, ...AssumptionKey[]];

/** One assumptions-table row as the browser sends it back. Extra fields are dropped. */
export const ReviewRowSchema = z.object({
  key: z.enum(KEYS),
  label: z.string().max(200),
  value: z.number().finite().nullable(),
  unit: z.string().max(50),
  source: z.enum(["quote", "seller", "benchmark", "default"]),
  quote: z.string().max(2000).optional(),
  citation: z.string().max(2000).optional(),
  confirmed: z.boolean(),
});

export const NarrativeRequestSchema = z.object({
  rows: z
    .array(ReviewRowSchema)
    .min(1)
    .max(40)
    .refine((rows) => new Set(rows.map((r) => r.key)).size === rows.length, "Each assumption can appear once."),
  drivers: DriversSchema,
});
