/**
 * priority-brief contract: input snapshot, the deterministic fallback sentence, and the schema.
 * Shared by server and client. Never auto-generated: the console calls it only when staff press
 * "Why is this urgent?".
 */
import { z } from "zod";

export const ReasonSchema = z.object({
  component: z.string(),
  points: z.number(),
  text: z.string(),
  source: z.string(),
});

export const PriorityBriefInputSchema = z.object({
  report_id: z.string().min(1),
  /** priorityHash(input): the saved sentence is reused until this changes. */
  hash: z.string().min(1),
  title: z.string(),
  address: z.string(),
  score: z.number(),
  urgent: z.boolean(),
  urgent_rules: z.array(z.string()),
  reasons: z.array(ReasonSchema),
});
export type PriorityBriefInput = z.input<typeof PriorityBriefInputSchema>;

export const BRIEF_SYSTEM = `You help City of Chicago street repair staff decide what to fix first.
Write ONE plain-language sentence, at most 30 words, that tells City staff why this report is at the top of their list.
Use only the facts given. Do not invent numbers, names, or dates. Do not mention the score. No lists, no quotes.
Return only JSON matching the schema.`;

export const BRIEF_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["sentence"],
  properties: { sentence: { type: "string" } },
};
export const BriefOutputSchema = z.object({ sentence: z.string().min(8).max(300) });

// "City" is a proper noun in reasons ("City said fixed"), so it keeps its capital.
const lowerFirst = (s: string) => (!s || /^City\b/.test(s) ? s : s[0]!.toLowerCase() + s.slice(1));

/** Fallback when the AI call times out or fails: built only from the formula's own reasons. */
export function fallbackBrief(input: Pick<PriorityBriefInput, "title" | "urgent_rules" | "reasons">): string {
  const parts = [...input.urgent_rules, ...input.reasons.map((r) => r.text)]
    .map(lowerFirst)
    .filter((p, i, all) => all.indexOf(p) === i)
    .slice(0, 3);
  if (!parts.length) return `${input.title} has no urgent signals right now.`;
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `${input.title} is near the top because ${list}.`;
}
