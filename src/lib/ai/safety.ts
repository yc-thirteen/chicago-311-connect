/**
 * safety-score contract (SPEC §7.8). When a new report is created, a cheap model answers one
 * question from the report's title and crew note: "Is this a safety risk to people?" (0–1). The
 * score is saved on the report and becomes the DANGER input of the priority formula; the ranking
 * itself stays a formula with no AI. Never called for a +1.
 */
import { z } from "zod";

export const SafetyInputSchema = z.object({
  /** uuid of an app-created report, or the demo_key (m1…) of a seeded one. */
  report_id: z.string().min(1).max(64),
});
export type SafetyInput = z.input<typeof SafetyInputSchema>;

export const SAFETY_SYSTEM = `You help City of Chicago street repair staff triage 311 reports.
Answer one question: is this problem a safety risk to people (people walking, on bikes, or in cars)?
score: a number from 0 to 1. 0 = no risk (cosmetic), 0.5 = could hurt someone soon, 1 = immediate danger.
reason: under 10 words, plain language, about who could get hurt and how.
Use only the report text. Return only JSON matching the schema.`;

export const SAFETY_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["score", "reason"],
  properties: { score: { type: "number" }, reason: { type: "string" } },
};

export const SafetyOutputSchema = z.object({
  score: z.number().min(0).max(1),
  reason: z.string().min(2).max(120),
});
export type SafetyOutput = z.infer<typeof SafetyOutputSchema>;

/** The report text the model reads. Title + crew note (category and address as context). */
export function safetyPrompt(r: { title: string | null; crew_note: string | null; category: string; address: string | null }) {
  return [
    `Category: ${r.category}`,
    `Title: ${r.title ?? "(none)"}`,
    `Crew note: ${r.crew_note ?? "(none)"}`,
    r.address ? `Location: ${r.address}, Chicago` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
