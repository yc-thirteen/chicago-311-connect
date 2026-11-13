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

/** One urgency component (severity, reports, waiting, safety, petition, disputed) and its points. */
export const ComponentSchema = z.object({
  component: z.string(),
  label: z.string(),
  points: z.number(),
  max: z.number(),
  /** The fact behind it: "Severity 4 of 5", "Bike lane", "7 of 8 signatures". */
  detail: z.string(),
});

export const PriorityBriefInputSchema = z.object({
  /** A report id, or a repair project's block id (kind "project"). */
  report_id: z.string().min(1),
  kind: z.enum(["report", "project"]).optional(),
  /** priorityHash(input): the saved sentence is reused until this changes. */
  hash: z.string().min(1),
  title: z.string(),
  address: z.string(),
  score: z.number(),
  urgent: z.boolean(),
  urgent_rules: z.array(z.string()),
  reasons: z.array(ReasonSchema),
  /** Projects: all 6 urgency components with their points, and the rank in the queue. */
  components: z.array(ComponentSchema).max(6).optional(),
  rank: z.number().int().min(1).optional(),
  total: z.number().int().min(1).optional(),
});
export type PriorityBriefInput = z.input<typeof PriorityBriefInputSchema>;

export const BRIEF_SYSTEM = `You help City of Chicago street repair staff decide what to fix first.
Write ONE plain-language sentence, at most 30 words, that tells City staff why this report or repair project ranks where it does on their list.
When urgency components are given, lead with the facts that add the most points; ignore components with 0 points.
Use only the facts given. Do not invent numbers, names, or dates. Do not mention the score or points. No lists, no quotes.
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

const pts = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: 1 })} ${n === 1 ? "pt" : "pts"}`;

/**
 * Fallback when the AI call times out or fails: built only from the formula's own reasons. For a
 * project, from its urgency components: the rank, the score and the 3 components that add the
 * most points (the queue's reason chip first).
 */
export function fallbackBrief(
  input: Pick<PriorityBriefInput, "title" | "urgent_rules" | "reasons"> & Partial<Pick<PriorityBriefInput, "components" | "rank" | "total" | "score">>,
): string {
  if (input.components?.length) {
    const scored = input.components.filter((c) => c.points > 0);
    const first = input.reasons[0]?.component;
    const top = [...scored]
      .sort((a, b) => Number(b.component === first) - Number(a.component === first) || b.points - a.points)
      .slice(0, 3)
      .map((c) => {
        const reason = input.reasons.find((r) => r.component === c.component);
        const fact = c.component === "safety" && c.detail ? `safety risk (${lowerFirst(c.detail)})` : lowerFirst(reason?.text ?? c.label);
        return `${fact} (${pts(c.points)})`;
      });
    const where = input.rank && input.total ? `ranks #${input.rank.toLocaleString("en-US")} of ${input.total.toLocaleString("en-US")}` : "is ranked";
    const head = `${input.title} ${where} with ${Math.round(input.score ?? 0).toLocaleString("en-US")} of 100 points`;
    if (!top.length) return `${head}: no urgency signals right now.`;
    const list = top.length === 1 ? top[0] : `${top.slice(0, -1).join(", ")} and ${top[top.length - 1]}`;
    return `${head}: ${list}.`;
  }
  return reportFallback(input);
}

function reportFallback(input: Pick<PriorityBriefInput, "title" | "urgent_rules" | "reasons">): string {
  const parts = [...input.urgent_rules, ...input.reasons.map((r) => r.text)]
    .map(lowerFirst)
    .filter((p, i, all) => all.indexOf(p) === i)
    .slice(0, 3);
  if (!parts.length) return `${input.title} has no urgent signals right now.`;
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `${input.title} is near the top because ${list}.`;
}
