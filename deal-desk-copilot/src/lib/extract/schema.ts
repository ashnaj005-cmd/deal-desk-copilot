import { z } from "zod";
import type { AssumptionKey } from "../roi/assumptions";
import { KEY_META } from "./keys";

const KEYS = Object.keys(KEY_META) as [AssumptionKey, ...AssumptionKey[]];

/** What the model returns. Code verifies every row before the seller sees it. */
export const ExtractedRowSchema = z.object({
  key: z.enum(KEYS),
  value: z.number().nullable(),
  unit: z.string(),
  /** Exact words copied from the notes, or null when the value isn't stated. */
  quote: z.string().nullable(),
  /** Arithmetic that turns numbers in the quote into the value, e.g. "1.5 * 5". */
  formula: z.string().nullable(),
});

export const ExtractionSchema = z.object({ rows: z.array(ExtractedRowSchema) });

export type ExtractedRow = z.infer<typeof ExtractedRowSchema>;
export type ExtractionOutput = z.infer<typeof ExtractionSchema>;
