/**
 * AI call log (SPEC §7.8 "Honesty and cost"). Every call is written to the server console and,
 * when docs/sql/002_priority.sql has been applied, to the ai_calls table. Missing table or env
 * vars are skipped silently so logging never breaks a request.
 */
import type { AiCallInfo } from "./models";

export type AiCallLog = AiCallInfo & { report_id: string | null };

export async function logAiCall(entry: AiCallLog) {
  console.log("[ai-call]", JSON.stringify(entry));
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // The generated Database types don't include ai_calls until Lovable regenerates them.
    const table = supabaseAdmin.from("ai_calls" as never) as unknown as {
      insert: (row: Record<string, unknown>) => Promise<{ error: unknown }>;
    };
    await table.insert({ ...entry, created_at: new Date().toISOString() });
  } catch {
    // No table or no service-role env in this environment: console log only.
  }
}
