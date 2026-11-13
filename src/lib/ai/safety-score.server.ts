/**
 * safety-score (server only). One call per report, ever: if the report already has a score, it is
 * returned without calling the model. The report text is read from the database row (never from
 * the request), and the score is written with the service role, since the public can't update
 * reports. Unknown ids make no call.
 */
import { callClaude, parseJsonText } from "./anthropic.server";
import { adminTable, isUuid } from "./db.server";
import { SAFETY_MODEL, type AiCallInfo } from "./models";
import { SAFETY_JSON_SCHEMA, SAFETY_SYSTEM, SafetyOutputSchema, safetyPrompt, type SafetyInput } from "./safety";

export type SafetyResponse = {
  report_id: string;
  score: number | null;
  reason: string | null;
  source: "ai" | "saved" | "fallback";
  fallback_reason: string | null;
  call: AiCallInfo | null;
};

type Row = {
  id: string;
  demo_key: string | null;
  title: string | null;
  crew_note: string | null;
  category: string;
  address: string | null;
  parent_id: string | null;
  safety_score: number | null;
  safety_reason: string | null;
};

export async function runSafetyScore(input: SafetyInput): Promise<SafetyResponse> {
  const out = (p: Partial<SafetyResponse>): SafetyResponse => ({
    report_id: input.report_id,
    score: null,
    reason: null,
    source: "fallback",
    fallback_reason: null,
    call: null,
    ...p,
  });
  const t = await adminTable("reports");
  if (!t) return out({ fallback_reason: "no_database" });
  const { data: row, error } = await t
    .select<Row[]>("id,demo_key,title,crew_note,category,address,parent_id,safety_score,safety_reason")
    .eq(isUuid(input.report_id) ? "id" : "demo_key", input.report_id)
    .maybeSingle();
  if (error || !row) return out({ fallback_reason: "not_found" });
  if (row.parent_id) return out({ report_id: row.id, fallback_reason: "plus_one" }); // a +1 never calls AI
  if (row.safety_score != null) {
    return out({ report_id: row.id, score: Number(row.safety_score), reason: row.safety_reason, source: "saved" });
  }

  const res = await callClaude({
    fn: "safety-score",
    reportId: row.demo_key ?? row.id,
    model: SAFETY_MODEL,
    maxTokens: 512,
    schema: SAFETY_JSON_SCHEMA,
    system: [{ type: "text", text: SAFETY_SYSTEM, cache_control: { type: "ephemeral" } }],
    content: [{ type: "text", text: safetyPrompt(row) }],
  });
  if (!res.ok) return out({ report_id: row.id, fallback_reason: res.error, call: res.call });
  const parsed = SafetyOutputSchema.safeParse(parseJsonText(res.text));
  if (!parsed.success) return out({ report_id: row.id, fallback_reason: "invalid_json", call: res.call });

  const score = Math.round(parsed.data.score * 100) / 100;
  const reason = parsed.data.reason.trim();
  await t
    .update({ safety_score: score, safety_reason: reason, safety_model: SAFETY_MODEL, safety_scored_at: new Date().toISOString() })
    .eq("id", row.id);
  return out({ report_id: row.id, score, reason, source: "ai", call: res.call });
}
