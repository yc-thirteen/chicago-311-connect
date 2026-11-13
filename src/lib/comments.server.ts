/**
 * Server-only: insert an official ward reply with the service role (bypasses RLS).
 * Returns { ok: false } instead of throwing when the table, the report or the env is missing,
 * so the console keeps the reply locally and the demo never hangs.
 */
import { WARD } from "./config";
import { adminTable, isUuid } from "./ai/db.server";
import { validateCommentBody } from "./thread-rules";

export type WardReplyRow = {
  id: string;
  report_id: string;
  kind: "ward_reply";
  author_display: string;
  body: string;
  photo_urls: string[];
  verdict: null;
  ai_label: null;
  is_official: true;
  flagged: false;
  is_demo: true;
  demo_key: string | null;
  created_at: string;
};

export type WardReplyResult = { ok: true; row: WardReplyRow } | { ok: false; reason: string; row: null };

export async function insertWardReply(input: { report_id: string; body: string }): Promise<WardReplyResult> {
  const err = validateCommentBody(input.body);
  if (err) return { ok: false, reason: "invalid", row: null };
  const [reports, comments] = await Promise.all([adminTable("reports"), adminTable("comments")]);
  if (!reports || !comments) return { ok: false, reason: "no_database", row: null };
  try {
    let reportUuid = isUuid(input.report_id) ? input.report_id : null;
    if (!reportUuid) {
      const { data } = await reports.select<{ id: string }[]>("id").eq("demo_key", input.report_id).maybeSingle();
      reportUuid = data?.id ?? null;
    }
    if (!reportUuid) return { ok: false, reason: "not_found", row: null };
    const { data, error } = await comments
      .insert({
        report_id: reportUuid,
        kind: "ward_reply",
        author_display: `Ward ${WARD} office`,
        body: input.body.trim(),
        photo_urls: [],
        is_official: true,
        flagged: false,
        is_demo: true,
      })
      .select<WardReplyRow[]>("*");
    const row = data?.[0];
    if (error || !row) return { ok: false, reason: error?.message ?? "insert_failed", row: null };
    return { ok: true, row };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "error", row: null };
  }
}
