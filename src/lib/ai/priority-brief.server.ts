/**
 * priority-brief (SPEC §7.8). One sentence explaining why a report is urgent. Saved to the report
 * row (priority_brief + priority_brief_hash) and reused until the report's priority inputs change,
 * so repeated clicks make no new AI call. 8 s timeout with a deterministic fallback.
 */
import { callClaude, parseJsonText } from "./anthropic.server";
import { BRIEF_MODEL, type AiCallInfo } from "./models";
import { BRIEF_JSON_SCHEMA, BRIEF_SYSTEM, BriefOutputSchema, fallbackBrief, type PriorityBriefInput } from "./brief";

export type PriorityBriefResponse = {
  sentence: string;
  source: "saved" | "ai" | "fallback";
  hash: string;
  call: AiCallInfo | null;
};

type ReportsTable = {
  select: (cols: string) => {
    eq: (col: string, v: string) => { maybeSingle: () => Promise<{ data: { priority_brief?: string | null; priority_brief_hash?: string | null } | null; error: unknown }> };
  };
  update: (row: Record<string, unknown>) => { eq: (col: string, v: string) => Promise<{ error: unknown }> };
};

async function reportsTable(): Promise<ReportsTable | null> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return supabaseAdmin.from("reports" as never) as unknown as ReportsTable;
  } catch {
    return null;
  }
}

export async function runPriorityBrief(input: PriorityBriefInput): Promise<PriorityBriefResponse> {
  // A repair project (a block id) has no reports row: the browser caches its sentence per hash.
  const table = input.kind === "project" ? null : await reportsTable();
  if (table) {
    try {
      const { data } = await table.select("priority_brief, priority_brief_hash").eq("id", input.report_id).maybeSingle();
      if (data?.priority_brief && data.priority_brief_hash === input.hash) {
        return { sentence: data.priority_brief, source: "saved", hash: input.hash, call: null };
      }
    } catch {
      // Demo ids (m1…) aren't rows yet, or the table doesn't exist: generate below.
    }
  }

  const facts = {
    [input.kind === "project" ? "repair_project" : "report"]: { title: input.title, address: input.address },
    ...(input.rank && input.total ? { rank: `${input.rank} of ${input.total}` } : {}),
    urgent_because: input.urgent_rules,
    reasons_in_order: input.reasons.map((r) => ({ reason: r.text, from: r.source })),
    // The 6 urgency components (severity, reports, waiting, safety, petition, disputed).
    ...(input.components?.length
      ? { urgency_components: input.components.map((c) => ({ component: c.label, points: c.points, of: c.max, fact: c.detail })) }
      : {}),
  };
  const res = await callClaude({
    fn: "priority-brief",
    reportId: input.report_id,
    model: BRIEF_MODEL,
    maxTokens: 1024,
    schema: BRIEF_JSON_SCHEMA,
    system: [{ type: "text", text: BRIEF_SYSTEM, cache_control: { type: "ephemeral" } }],
    content: [{ type: "text", text: JSON.stringify(facts) }],
  });

  let sentence: string;
  let source: PriorityBriefResponse["source"];
  const parsed = res.ok ? BriefOutputSchema.safeParse(parseJsonText(res.text)) : null;
  if (parsed?.success) {
    sentence = parsed.data.sentence.trim();
    source = "ai";
  } else {
    sentence = fallbackBrief(input);
    source = "fallback";
  }

  if (table && source === "ai") {
    try {
      await table.update({ priority_brief: sentence, priority_brief_hash: input.hash }).eq("id", input.report_id);
    } catch {
      // Not a stored report yet; the client helper caches it locally.
    }
  }
  return { sentence, source, hash: input.hash, call: res.call };
}
