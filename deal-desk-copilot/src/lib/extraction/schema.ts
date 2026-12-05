import { z } from "zod";
import { ALL_KEYS } from "./catalog";

/**
 * What the AI returns. It reports numbers exactly as the buyer said them,
 * with the period and any "each" count, and never converts or multiplies:
 * code does that in parse.ts.
 */
export const ExtractedRowSchema = z.object({
  key: z.enum(ALL_KEYS),
  status: z
    .enum(["stated", "missing"])
    .describe('"missing" when the notes give no specific number, or only a vague one.'),
  statedNumber: z
    .number()
    .nullable()
    .describe("The number exactly as said, before any conversion. 1.5 for 'an hour and a half a day'. null when missing."),
  statedPeriod: z
    .enum(["none", "day", "week", "month", "quarter", "year"])
    .describe("The period the buyer attached to the number. 'none' for counts, one-time fees, or salaries said without a period."),
  isPercent: z.boolean().describe("True when the number was said as a percentage."),
  eachCount: z
    .number()
    .nullable()
    .describe("When the number is per item ('2 hires at $55,000 each'), the item count (2). Otherwise null."),
  quote: z
    .string()
    .describe("The exact words from the notes that contain the number, copied character for character. Empty when missing."),
  note: z.string().describe("One short sentence: why it is missing, or anything the seller should double-check."),
});

export const ExtractionSchema = z.object({
  drivers: z
    .array(z.enum(["time", "costAvoided", "revenue"]))
    .describe("Value drivers the buyer actually discussed."),
  rows: z.array(ExtractedRowSchema),
  unquantifiedClaims: z
    .array(
      z.object({
        quote: z.string().describe("Exact words from the notes."),
        reason: z.string().describe("Why this must not become a number in the case."),
      }),
    )
    .describe("Vague or aspirational claims ('could double our pipeline') that must stay out of the math."),
});

export type ExtractedRow = z.infer<typeof ExtractedRowSchema>;
export type Extraction = z.infer<typeof ExtractionSchema>;
