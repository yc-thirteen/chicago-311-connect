/**
 * Server-only: insert an official City reply with the service role (bypasses RLS).
 * Returns { ok: false } instead of throwing when the table, the report or the env is missing,
 * so the console keeps the reply locally and the demo never hangs.
 */
import { adminTable, isUuid } from "./ai/db.server";
import { validateCommentBody } from "./thread-rules";

export type OfficialReplyRow = {
  id: string;
  report_id: string;
  kind: "official_reply";
  author_display: string;
  body: string;
  photo_urls: string[];
  verdict: null;
  ai_label: null;
  is_official: true;
  notify_all: boolean;
  flagged: false;
  is_demo: true;
  demo_key: string | null;
  created_at: string;
};

export type OfficialReplyResult = { ok: true; row: OfficialReplyRow } | { ok: false; reason: string; row: null };

export async function insertOfficialReply(input: {
  report_id: string;
  body: string;
  notify_all?: boolean | undefined;
}): Promise<OfficialReplyResult> {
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
        kind: "official_reply",
        author_display: "City of Chicago",
        body: input.body.trim(),
        photo_urls: [],
        is_official: true,
        notify_all: input.notify_all !== false,
        flagged: false,
        is_demo: true,
      })
      .select<OfficialReplyRow[]>("*");
    const row = data?.[0];
    if (error || !row) return { ok: false, reason: error?.message ?? "insert_failed", row: null };
    return { ok: true, row };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "error", row: null };
  }
}
