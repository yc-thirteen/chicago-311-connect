/**
 * Server-only database access for the AI functions (service role: bypasses RLS, never in the
 * browser). Generated Supabase types don't include the demo tables yet, so access goes through a
 * narrow untyped view. Returns null when the service-role env vars are missing (tests, local dev).
 */
type Res<T> = PromiseLike<{ data: T | null; error: { message: string; code?: string } | null }>;

export type Query<T> = Res<T> & {
  eq(col: string, v: unknown): Query<T>;
  neq(col: string, v: unknown): Query<T>;
  in(col: string, v: unknown[]): Query<T>;
  is(col: string, v: null): Query<T>;
  not(col: string, op: string, v: unknown): Query<T>;
  gte(col: string, v: unknown): Query<T>;
  order(col: string, o: { ascending: boolean }): Query<T>;
  limit(n: number): Query<T>;
  maybeSingle(): Res<T extends (infer U)[] ? U : T>;
};

export type AdminTable = {
  select<T = Record<string, unknown>[]>(cols: string): Query<T>;
  insert(row: Record<string, unknown> | Record<string, unknown>[]): Query<Record<string, unknown>[]> & {
    select<T = Record<string, unknown>[]>(cols: string): Query<T>;
  };
  update(row: Record<string, unknown>): Query<Record<string, unknown>[]>;
  upsert(row: Record<string, unknown> | Record<string, unknown>[], o: { onConflict: string }): Query<Record<string, unknown>[]>;
};

export async function adminTable(name: string): Promise<AdminTable | null> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return supabaseAdmin.from(name as never) as unknown as AdminTable;
  } catch {
    return null;
  }
}

/** Seeded demo reports are addressed by demo_key (m1…); app-created ones by uuid. */
export function isUuid(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}
