import { z } from "zod";

/** The one-page CFO narrative, as structured output. */
export const NarrativeSchema = z.object({
  headline: z.string().describe("One sentence with the conservative payback and 3-year ROI."),
  sections: z
    .array(
      z.object({
        heading: z.string(),
        body: z.string().describe("Plain prose, 2-4 sentences. No markdown."),
      }),
    )
    .describe("In order: The problem, The conservative case, What could change it, The ask."),
});

export type Narrative = z.infer<typeof NarrativeSchema>;

/** One string holding every word of the narrative, for the number check. */
export function narrativeText(n: Narrative): string {
  return [n.headline, ...n.sections.flatMap((s) => [s.heading, s.body])].join("\n\n");
}
