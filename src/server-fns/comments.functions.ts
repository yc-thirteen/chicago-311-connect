/**
 * Official ward replies in a report's conversation (docs/sql/007_comments.sql). The public can't
 * insert official rows (RLS), so the console posts them through this server function, which uses
 * the service role. Prefer postWardReply() in src/lib/comments-store.ts: it falls back to a local
 * copy (tagged Simulated) when the table or the service key is missing.
 *
 * PRODUCTION TO-DO: the console sign-in is simulated, so anyone could call this. Gate it on a real
 * staff session (Supabase auth + a ward_staff role) before launch.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const WardReplySchema = z.object({
  report_id: z.string().min(1).max(64),
  body: z.string().min(1).max(600),
});

export const postWardReply = createServerFn({ method: "POST" })
  .validator((data: unknown) => WardReplySchema.parse(data))
  .handler(async ({ data }) => {
    const { insertWardReply } = await import("@/lib/comments.server");
    return insertWardReply(data);
  });
