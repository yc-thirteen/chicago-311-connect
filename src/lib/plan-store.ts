/**
 * The City's repair schedule (the projects selected in the AI Priority Queue). One source of truth
 * for both platforms: the console selects, removes and publishes; the resident app reads
 * `scheduledForMarker` (month, treatment and predicted cost: repair costs are public) once a
 * block's item is published. `amount` is the AI predicted cost (prediction costMid) at selection.
 *
 * Storage: Supabase `work_orders` (status 'in_plan' | 'published', sort_order, variant, month —
 * docs/sql/003_plan.sql) with a realtime subscription when the table exists. Fallback that always
 * works for the two-tab demo: localStorage + BroadcastChannel + storage events (same pattern as
 * src/lib/reports-store.ts). Browser APIs are touched only in subscriptions and actions.
 */
import { useSyncExternalStore } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { AREA_ID } from "./config";
import { knownBlockIds, onlyKnownBlocks } from "./db-blocks";
import { BLOCKS, blockForMarker } from "./blocks";

export type PlanItem = {
  blockId: string;
  /** Predicted cost in dollars (prediction costMid when selected). */
  amount: number;
  quantities: Record<string, number>;
  sortOrder: number;
  status: "in_plan" | "published";
  /** Scheduled month, e.g. "May 2027". */
  month: string;
  /** Legacy column; the queue always schedules the full repair. */
  variant: "full" | "patch";
};
export type Plan = { items: PlanItem[]; publishedAt: number | null };
/** What restorePlan() needs to undo a change (e.g. AI auto-select). */
export type PlanSnapshot = Plan;
export type AddInput = Omit<PlanItem, "sortOrder" | "status"> & { status?: PlanItem["status"] | undefined };

const KEY = "fix311.plan.v1";
const LEGACY_KEY = "fix311.wardPlan.v1";
const CHANNEL = "fix311-plan";
const EMPTY: Plan = { items: [], publishedAt: null };

let cache: Plan | null = null;
const listeners = new Set<() => void>();
let bc: BroadcastChannel | null = null;

function emit() {
  listeners.forEach((l) => l());
}

/** One-time migration from the earlier fund-and-publish store. */
function migrateLegacy(): Plan | null {
  try {
    const raw = window.localStorage.getItem(LEGACY_KEY);
    if (!raw) return null;
    const old = JSON.parse(raw) as { funded?: { blockId: string; amount: number; quantities: Record<string, number> }[]; published?: boolean };
    window.localStorage.removeItem(LEGACY_KEY);
    const items = (old.funded ?? []).map((f, i): PlanItem => ({
      blockId: f.blockId,
      amount: f.amount,
      quantities: f.quantities,
      sortOrder: i,
      status: old.published ? "published" : "in_plan",
      month: BLOCKS.find((b) => b.id === f.blockId)?.draft.month ?? "2027",
      variant: "full",
    }));
    return { items, publishedAt: old.published ? Date.now() : null };
  } catch {
    return null;
  }
}

function read(): Plan {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(KEY);
    cache = raw ? { ...EMPTY, ...(JSON.parse(raw) as Plan) } : (migrateLegacy() ?? EMPTY);
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function write(next: Plan, opts: { broadcast?: boolean; remote?: PlanItem[] | "all" } = {}) {
  cache = { items: [...next.items].sort((a, b) => a.sortOrder - b.sortOrder), publishedAt: next.publishedAt };
  window.localStorage.setItem(KEY, JSON.stringify(cache));
  if (opts.broadcast !== false) bc?.postMessage(cache);
  emit();
  if (opts.remote) void pushRemote(opts.remote === "all" ? cache.items : opts.remote, cache);
}

// ---------------------------------------------------------------------------
// Remote (Supabase work_orders). Untyped until the SQL is applied (generated types are empty).
// ---------------------------------------------------------------------------

type Row = {
  block_id: string;
  status: string;
  estimate_total: number | null;
  line_items: Record<string, number> | null;
  sort_order: number | null;
  scheduled_label: string | null;
  variant: string | null;
  published_at: string | null;
};
type PgError = { code?: string; message: string } | null;
type UntypedTable = {
  select(cols: string): { eq(c: string, v: number): PromiseLike<{ data: Row[] | null; error: PgError }> };
  upsert(rows: Record<string, unknown>[], o: { onConflict: string }): PromiseLike<{ error: PgError }>;
  update(v: Record<string, unknown>): { eq(c: string, v: string | number): { in(c: string, v: string[]): PromiseLike<{ error: PgError }> } };
};
const table = (name: string) => (supabase as unknown as { from(t: string): UntypedTable }).from(name);

let remoteState: "idle" | "loading" | "live" | "off" = "idle";
let channel: RealtimeChannel | null = null;

function fromRows(rows: Row[]): Plan {
  const items = rows
    .filter((r) => r.status === "in_plan" || r.status === "published")
    .map((r): PlanItem => ({
      blockId: r.block_id,
      amount: Number(r.estimate_total ?? 0),
      quantities: r.line_items ?? {},
      sortOrder: r.sort_order ?? 0,
      status: r.status as PlanItem["status"],
      month: r.scheduled_label ?? BLOCKS.find((b) => b.id === r.block_id)?.draft.month ?? "2027",
      variant: r.variant === "patch" ? "patch" : "full",
    }));
  const published = rows.map((r) => (r.published_at ? Date.parse(r.published_at) : 0)).filter(Boolean);
  return { items, publishedAt: published.length ? Math.max(...published) : null };
}

async function refetch() {
  const { data, error } = await table("work_orders").select("block_id,status,estimate_total,line_items,sort_order,scheduled_label,variant,published_at").eq("ward", AREA_ID);
  if (error) throw error;
  const next = fromRows(data ?? []);
  // Keep this device's items for blocks the database doesn't have yet (docs/sql/012_new_blocks.sql).
  const ids = await knownBlockIds();
  const localOnly = ids ? read().items.filter((i) => !ids.has(i.blockId)) : [];
  write(localOnly.length ? { ...next, items: [...next.items, ...localOnly] } : next, { broadcast: true });
}

async function startRemote() {
  if (remoteState !== "idle") return;
  remoteState = "loading";
  try {
    await refetch();
    remoteState = "live";
    channel = supabase
      .channel("fix311-plan")
      .on("postgres_changes", { event: "*", schema: "public", table: "work_orders" }, () => {
        void refetch().catch(() => {});
      })
      .subscribe();
  } catch {
    // work_orders not created yet / no sort_order column (003_plan.sql not applied): stay local.
    remoteState = "off";
  }
}

async function pushRemote(items: PlanItem[], plan: Plan) {
  if (remoteState !== "live") return;
  const all = items.map((i) => ({
    block_id: i.blockId,
    ward: AREA_ID,
    status: i.status,
    estimate_total: i.amount,
    line_items: i.quantities,
    sort_order: i.sortOrder,
    scheduled_label: i.month,
    variant: i.variant,
    published_at: i.status === "published" && plan.publishedAt ? new Date(plan.publishedAt).toISOString() : null,
    is_demo: true,
  }));
  // Blocks missing from public.blocks (docs/sql/012_new_blocks.sql) stay on this device.
  const rows = await onlyKnownBlocks(all);
  const { error } = rows.length ? await table("work_orders").upsert(rows, { onConflict: "block_id" }) : { error: null };
  if (error) console.warn("[plan-store] remote write failed, kept on device:", error.message);
}

async function demoteRemote(blockIds: string[]) {
  if (remoteState !== "live" || !blockIds.length) return;
  const { error } = await table("work_orders").update({ status: "draft", published_at: null }).eq("ward", AREA_ID).in("block_id", blockIds);
  if (error) console.warn("[plan-store] remote remove failed:", error.message);
}

// ---------------------------------------------------------------------------
// Subscription
// ---------------------------------------------------------------------------

let started = false;
function ensureStarted() {
  if (started || typeof window === "undefined") return;
  started = true;
  if ("BroadcastChannel" in window) {
    bc = new BroadcastChannel(CHANNEL);
    bc.onmessage = (e: MessageEvent<Plan>) => {
      cache = e.data;
      emit();
    };
  }
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) {
      cache = null;
      emit();
    }
  });
  void startRemote();
}

function subscribe(l: () => void) {
  ensureStarted();
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** The plan. SSR / before hydration: empty. */
export function usePlan(): Plan {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/** Current plan outside React (event handlers). */
export function getPlan(): Plan {
  ensureStarted();
  return read();
}

// ---------------------------------------------------------------------------
// Actions (event handlers only)
// ---------------------------------------------------------------------------

export function addToPlan(input: AddInput) {
  const p = read();
  const existing = p.items.find((i) => i.blockId === input.blockId);
  const sortOrder = existing?.sortOrder ?? (p.items.reduce((m, i) => Math.max(m, i.sortOrder), -1) + 1);
  const item: PlanItem = { ...input, status: input.status ?? "in_plan", sortOrder };
  write({ ...p, items: [...p.items.filter((i) => i.blockId !== input.blockId), item] }, { remote: [item] });
}

export function removeFromPlan(blockId: string) {
  const p = read();
  write({ ...p, items: p.items.filter((i) => i.blockId !== blockId) });
  void demoteRemote([blockId]);
}

export function clearPlan() {
  const p = read();
  const ids = p.items.map((i) => i.blockId);
  write(EMPTY);
  void demoteRemote(ids);
}

/** Publish the repair schedule: every item becomes published; residents of those blocks see it. */
export function publishPlan() {
  const p = read();
  write({ items: p.items.map((i) => ({ ...i, status: "published" as const })), publishedAt: Date.now() }, { remote: "all" });
}

/**
 * Add several items one by one (150 ms apart) and return a snapshot for Undo. Used by
 * "AI auto-select urgent"; the caller picks the items (src/lib/priority-queue.ts), no AI involved.
 */
export function addManyToPlan(items: AddInput[], opts: { staggerMs?: number } = {}): PlanSnapshot {
  const snapshot = read();
  const stagger = opts.staggerMs ?? 150;
  items.forEach((item, i) => {
    if (stagger <= 0) addToPlan(item);
    else window.setTimeout(() => addToPlan(item), i * stagger);
  });
  return snapshot;
}

/** Remove several blocks at once (turning "AI auto-select urgent" off). */
export function removeManyFromPlan(blockIds: string[]) {
  if (!blockIds.length) return;
  const p = read();
  const drop = new Set(blockIds);
  write({ ...p, items: p.items.filter((i) => !drop.has(i.blockId)) });
  void demoteRemote(blockIds);
}

/** Undo: put the plan back exactly as it was. */
export function restorePlan(snapshot: PlanSnapshot) {
  const now = read();
  const keep = new Set(snapshot.items.map((i) => i.blockId));
  const dropped = now.items.filter((i) => !keep.has(i.blockId)).map((i) => i.blockId);
  write(snapshot, { remote: "all" });
  void demoteRemote(dropped);
}

// ---------------------------------------------------------------------------
// Resident side: "Scheduled by the City · Apr 2027 · predicted $112K"
// ---------------------------------------------------------------------------

/** Non-null only when the marker's block is in the PUBLISHED schedule. `cost` = predicted dollars. */
export function scheduledForMarker(plan: Plan, markerId: string): { month: string; treatmentLabel: string; cost: number } | null {
  const block = blockForMarker(markerId);
  if (!block) return null;
  const item = plan.items.find((i) => i.blockId === block.id && i.status === "published");
  if (!item) return null;
  const treatmentLabel = item.variant === "patch" ? "Patch repair" : block.draft.treatmentLabel;
  return { month: item.month, treatmentLabel, cost: item.amount };
}

export function plannedTotal(plan: Plan) {
  return plan.items.reduce((s, i) => s + i.amount, 0);
}
