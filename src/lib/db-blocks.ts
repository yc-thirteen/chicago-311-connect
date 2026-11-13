/**
 * Which repair projects (src/lib/blocks.ts) exist in public.blocks. work_orders.block_id references
 * public.blocks(id), so writing a work order for a block the database doesn't have yet fails with
 * 409 work_orders_block_id_fkey. Draft and plan writes skip those blocks (they stay on the device)
 * until docs/sql/012_new_blocks.sql is applied, with one console.warn for the session.
 * Browser only (called from effects and event handlers).
 */
import { supabase } from "@/integrations/supabase/client";

let known: Promise<Set<string> | null> | null = null;
let warned = false;

/** Block ids in public.blocks; null when the table can't be read (then nothing is filtered). */
export function knownBlockIds(): Promise<Set<string> | null> {
  return (known ??= (async () => {
    try {
      const { data, error } = await (supabase as unknown as {
        from(n: string): { select(c: string): PromiseLike<{ data: { id: string }[] | null; error: unknown }> };
      })
        .from("blocks")
        .select("id");
      if (error || !data) return null;
      return new Set(data.map((r) => r.id));
    } catch {
      return null;
    }
  })());
}

/** Keep the rows whose block exists in the database; warn once about the rest. */
export async function onlyKnownBlocks<T extends { block_id: string }>(rows: T[]): Promise<T[]> {
  const ids = await knownBlockIds();
  if (!ids) return rows;
  const ok = rows.filter((r) => ids.has(r.block_id));
  if (ok.length < rows.length && !warned) {
    warned = true;
    const missing = rows.filter((r) => !ids.has(r.block_id)).map((r) => r.block_id);
    console.warn(
      `[fix311] ${missing.length} repair projects aren't in the database yet (apply docs/sql/012_new_blocks.sql); kept on this device:`,
      missing.join(", "),
    );
  }
  return ok;
}
