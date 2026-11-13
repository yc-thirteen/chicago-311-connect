/**
 * The safety score (server only), computed by Jev (JEV_MODEL via src/lib/ai/jev.server.ts). One
 * call per report, ever: if the report already has a score, it is returned without calling the
 * model. The facts are read from the database row (never from the request), and the score is
 * written with the service role, since the public can't update reports. Unknown ids make no call.
 *
 * Fallback (no key, 8 s timeout, gateway error, invalid answer): score null and nothing saved, so
 * the urgency formula's "safety" component uses the map rules only (school / bike lane / dark
 * crosswalk / park / station in src/lib/priority.ts) until a later call succeeds.
 */
import { adminTable, isUuid } from "./db.server";
import { callJev, readScore, scrubPersonal } from "./jev.server";
import { SAFETY_MODEL, type AiCallInfo } from "./models";
import {
  SAFETY_QUESTION,
  SAFETY_QUESTION_KEY,
  safetyFacts,
  safetyLevelFor,
  safetyReason,
  safetyState,
  type SafetyFactsRow,
  type SafetyInput,
  type SafetyLevel,
} from "./safety";

export type SafetyResponse = {
  report_id: string;
  /** 0–1, 2 decimals. null = not scored (fallback). */
  score: number | null;
  /** "High" | "Moderate" | "Low" from the score (same thresholds as the urgency formula). */
  level: SafetyLevel | null;
  /** Short reason line built in code from the facts Jev read. */
  reason: string | null;
  source: "ai" | "saved" | "fallback";
  fallback_reason: string | null;
  call: AiCallInfo | null;
};

type Row = SafetyFactsRow & {
  id: string;
  demo_key: string | null;
  parent_id: string | null;
  safety_score: number | null;
  safety_reason: string | null;
};

const COLUMNS =
  "id,demo_key,title,crew_note,category,severity,hazard_to,lat,lng,created_at,neighbors,on_arterial,parent_id,safety_score,safety_reason";

export async function runSafetyScore(input: SafetyInput): Promise<SafetyResponse> {
  const out = (p: Partial<SafetyResponse>): SafetyResponse => {
    const r: SafetyResponse = {
      report_id: input.report_id,
      score: null,
      level: null,
      reason: null,
      source: "fallback",
      fallback_reason: null,
      call: null,
      ...p,
    };
    return { ...r, level: safetyLevelFor(r.score) };
  };
  const t = await adminTable("reports");
  if (!t) return out({ fallback_reason: "no_database" });
  const { data: row, error } = await t
    .select<Row[]>(COLUMNS)
    .eq(isUuid(input.report_id) ? "id" : "demo_key", input.report_id)
    .maybeSingle();
  if (error || !row) return out({ fallback_reason: "not_found" });
  if (row.parent_id) return out({ report_id: row.id, fallback_reason: "plus_one" }); // a +1 never calls AI
  if (row.safety_score != null) {
    return out({
      report_id: row.id,
      score: Number(row.safety_score),
      reason: row.safety_reason,
      source: "saved",
    });
  }

  const facts = safetyFacts(row, Date.now(), (s) => scrubPersonal(s, 300));
  const res = await callJev({
    fn: "safety-score",
    reportId: row.demo_key ?? row.id,
    questions: { [SAFETY_QUESTION_KEY]: SAFETY_QUESTION },
    state: safetyState(facts),
    parse: (answers) => readScore(answers, SAFETY_QUESTION_KEY, SAFETY_QUESTION.criteria),
  });
  if (!res.ok) return out({ report_id: row.id, fallback_reason: res.error, call: res.call });

  const score = Math.round(res.value.value * 100) / 100;
  const reason = safetyReason(facts);
  await t
    .update({
      safety_score: score,
      safety_reason: reason,
      safety_model: SAFETY_MODEL,
      safety_scored_at: new Date().toISOString(),
    })
    .eq("id", row.id);
  return out({ report_id: row.id, score, reason, source: "ai", call: res.call });
}
