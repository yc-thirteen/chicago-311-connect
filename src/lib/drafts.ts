/**
 * Precomputed draft work orders (SPEC §7.3b). Every block with open reports gets ONE draft,
 * computed the first time it's needed and reused until that block's reports change (keyed by a
 * hash of its reports + quantities). The popover and the "See details" panel read the saved draft,
 * so they open instantly, and planning makes 0 AI calls: prices come from the unit cost table
 * (src/lib/blocks.ts), never from a model. The draft-work-order AI step (treatment + quantities) is
 * starts from the seeded `block.draft` (the formula draft); the draft-work-order AI step
 * (src/lib/ai/draft-work-order.server.ts, Sonnet) runs ONCE per block on the server, ahead of time
 * (usePrecomputeDrafts on first console load), and saves its draft to work_orders. draftFor() then
 * returns the AI draft (source "ai") instead of the formula one; prices are always computed in code.
 *
 * Saved to Supabase work_orders (status 'draft') when the table exists; always memoized locally.
 */
import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AREA_ID } from "./config";
import { onlyKnownBlocks } from "./db-blocks";
import type { Category, DemoMarker } from "./demo-content";
import { AI_DRAFT_TREATMENTS, BLOCKS, TREATMENT_LABEL, estimate, totalReports, type Block, type Estimate, type Treatment, type UnitKey } from "./blocks";

export type Draft = {
  blockId: string;
  hash: string;
  estimate: Estimate;
  /** Cheaper fallback, if the alternative is a patch ("Add patch only, $2.1K"). */
  patch: { label: string; cost: number; note: string } | null;
  daysOnSite: number;
  window: string;
  month: string;
  treatmentLabel: string;
  /** The treatment priced in `estimate` (lets "See details" re-price edited quantities). */
  treatment: Treatment;
  /** Drafted from N resident photos + N City reports. */
  residentPhotos: number;
  cityReports: number;
  /** "ai" = drafted by draft-work-order (show the AiChip); "formula" = the seeded fallback. */
  source: "ai" | "formula";
  aiModel: string | null;
  /** Up to 3 short lines from the AI draft (empty for the formula draft). */
  rationale: string[];
  draftedAt: string | null;
};

function fnv(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

export function blockHash(b: Block) {
  return fnv(JSON.stringify([b.id, b.reports, b.markerIds, b.draft.treatment, b.draft.quantities]));
}

const memo = new Map<string, Draft>();
/** How many drafts were computed this session (they never call AI). */
export let draftsComputed = 0;

function compute(b: Block): Draft {
  draftsComputed++;
  const alt = b.draft.alternative;
  // Streetlight, tree and sidewalk projects are never AI-drafted: always the code estimate.
  const ai = AI_DRAFT_TREATMENTS.includes(b.draft.treatment) ? aiDrafts.get(b.id) : undefined;
  if (ai) return fromAi(b, ai);
  return {
    blockId: b.id,
    hash: blockHash(b),
    estimate: estimate(b.draft.treatment, b.draft.quantities),
    patch: alt.label.toLowerCase().startsWith("patch") ? alt : null,
    daysOnSite: b.draft.daysOnSite,
    window: b.draft.window,
    month: b.draft.month,
    treatmentLabel: b.draft.treatmentLabel,
    treatment: b.draft.treatment,
    residentPhotos: b.residentPhotos,
    cityReports: b.cityReports,
    source: "formula",
    aiModel: null,
    rationale: [],
    draftedAt: null,
  };
}

/* ---------- AI drafts (saved by the server in work_orders) ---------- */

type AiDraftRow = {
  block_id: string;
  ai_model: string;
  ai_treatment: string | null;
  line_items: Partial<Record<UnitKey, number>> | null;
  ai_rationale: string[] | null;
  ai_alternative: { treatment?: string; label?: string; quantities?: Partial<Record<UnitKey, number>>; note?: string; cost?: number } | null;
  days_on_site: number | null;
  work_window: string | null;
  scheduled_label: string | null;
  drafted_at: string | null;
};

const aiDrafts = new Map<string, AiDraftRow>();
let aiVersion = 0;
const aiListeners = new Set<() => void>();
function aiChanged() {
  aiVersion++;
  memo.clear();
  aiListeners.forEach((l) => l());
}

const asTreatment = (t: string | null | undefined, fallback: Treatment): Treatment =>
  (AI_DRAFT_TREATMENTS as string[]).includes(t ?? "") ? (t as Treatment) : fallback;

function fromAi(b: Block, r: AiDraftRow): Draft {
  const treatment = asTreatment(r.ai_treatment, b.draft.treatment);
  const alt = r.ai_alternative;
  const altTreatment = asTreatment(alt?.treatment, "patch");
  const altCost = alt?.quantities ? estimate(altTreatment, alt.quantities).total : (alt?.cost ?? 0);
  return {
    blockId: b.id,
    hash: blockHash(b),
    estimate: estimate(treatment, r.line_items ?? b.draft.quantities),
    patch: alt && altTreatment === "patch" && altCost > 0 ? { label: alt.label ?? "Patch only", cost: altCost, note: alt.note ?? "" } : null,
    daysOnSite: r.days_on_site ?? b.draft.daysOnSite,
    window: r.work_window ?? b.draft.window,
    month: r.scheduled_label ?? b.draft.month,
    treatmentLabel: TREATMENT_LABEL[treatment],
    treatment,
    residentPhotos: b.residentPhotos,
    cityReports: b.cityReports,
    source: "ai",
    aiModel: r.ai_model,
    rationale: (r.ai_rationale ?? []).slice(0, 3),
    draftedAt: r.drafted_at,
  };
}

/**
 * Do the 006 AI columns exist on work_orders? Asked ONCE with `select *` (never a 400), so the
 * console makes no failing requests before or after 006 is applied (QA-D #24).
 */
let aiColumnsProbe: Promise<boolean> | null = null;
export function hasAiColumns(): Promise<boolean> {
  if (!aiColumnsProbe) {
    aiColumnsProbe = (async () => {
      try {
        type P = { select(c: string): { limit(n: number): PromiseLike<{ data: Record<string, unknown>[] | null; error: unknown }> } };
        const { data, error } = await (supabase as unknown as { from(n: string): P }).from("work_orders").select("*").limit(1);
        if (error || !data?.[0]) return false;
        return "ai_model" in data[0];
      } catch {
        return false;
      }
    })();
  }
  return aiColumnsProbe;
}

let aiLoaded = false;
async function loadAiDrafts() {
  if (!(await hasAiColumns())) return; // 006 not applied yet: formula drafts only
  type Q = {
    select(c: string): { eq(c: string, v: number): { not(c: string, op: string, v: null): PromiseLike<{ data: AiDraftRow[] | null; error: unknown }> } };
  };
  try {
    const t = (supabase as unknown as { from(n: string): Q }).from("work_orders");
    const { data, error } = await t
      .select("block_id,ai_model,ai_treatment,line_items,ai_rationale,ai_alternative,days_on_site,work_window,scheduled_label,drafted_at")
      .eq("ward", AREA_ID)
      .not("ai_model", "is", null);
    if (error || !data) return;
    aiDrafts.clear();
    for (const r of data) aiDrafts.set(r.block_id, r);
    aiChanged();
  } catch {
    // 006 not applied yet: formula drafts only
  }
}

function startAiDrafts() {
  if (aiLoaded || typeof window === "undefined") return;
  aiLoaded = true;
  void loadAiDrafts();
  supabase
    .channel("fix311-drafts")
    .on("postgres_changes", { event: "*", schema: "public", table: "work_orders" }, () => void loadAiDrafts())
    .subscribe();
}

function subscribeAi(l: () => void) {
  startAiDrafts();
  aiListeners.add(l);
  return () => aiListeners.delete(l);
}

/**
 * Re-render when AI drafts arrive or change (call once near the top of the console; draftFor()
 * returns the AI draft afterwards). Returns a version number.
 */
export function useDraftsVersion(): number {
  return useSyncExternalStore(subscribeAi, () => aiVersion, () => 0);
}

/** One block's saved draft, live (AI when available, else the formula draft). */
export function useBlockDraft(blockId: string | null | undefined): Draft | null {
  useDraftsVersion();
  return blockId ? draftFor(blockId) : null;
}

const PRECOMPUTE_KEY = "fix311.precomputeDrafts.v1";
const PRECOMPUTE_EVERY_MS = 10 * 60_000;

/**
 * On the console's first load: ask the server to draft every block that lacks a current AI draft
 * (and safety-score seeded reports). The server skips anything already current, so repeat runs
 * make 0 AI calls; this browser also waits 10 minutes between runs (all tabs).
 */
export function usePrecomputeDrafts(): void {
  useEffect(() => {
    startAiDrafts();
    const last = Number(window.localStorage.getItem(PRECOMPUTE_KEY) ?? 0);
    if (Date.now() - last < PRECOMPUTE_EVERY_MS) return;
    window.localStorage.setItem(PRECOMPUTE_KEY, String(Date.now()));
    void (async () => {
      try {
        const [{ precomputeDrafts }, { recordAiCall }] = await Promise.all([
          import("@/server-fns/draft-work-order.functions"),
          import("@/lib/ai/client"),
        ]);
        const res = await precomputeDrafts();
        for (const c of res.calls) recordAiCall(c.fn === "draft-work-order" ? "precompute" : "precompute-safety", c);
        if (res.drafted.length) await loadAiDrafts();
      } catch {
        window.localStorage.removeItem(PRECOMPUTE_KEY);
      }
    })();
  }, []);
}

/** The saved draft for a block (computed once per reports hash; the AI draft when one exists). */
export function draftFor(blockOrId: Block | string): Draft | null {
  const b = typeof blockOrId === "string" ? BLOCKS.find((x) => x.id === blockOrId) : blockOrId;
  if (!b || totalReports(b) === 0) return null;
  const hash = blockHash(b);
  const hit = memo.get(b.id);
  if (hit && hit.hash === hash) return hit;
  const d = compute(b);
  memo.set(b.id, d);
  return d;
}

/** Warm every block's draft up front (seed time), and save drafts to work_orders if it exists. */
export function warmDrafts(): Draft[] {
  const all = BLOCKS.map((b) => draftFor(b)).filter((d): d is Draft => d !== null);
  void saveDraftsRemote(all);
  return all;
}

let savedRemote = false;
async function saveDraftsRemote(drafts: Draft[]) {
  if (savedRemote || typeof window === "undefined") return;
  savedRemote = true;
  type T = {
    select(c: string): { eq(c: string, v: number): PromiseLike<{ data: { block_id: string; status: string; reports_hash: string | null; ai_model?: string | null }[] | null; error: { message: string } | null }> };
    upsert(rows: Record<string, unknown>[], o: { onConflict: string }): PromiseLike<{ error: { message: string } | null }>;
  };
  const t = (supabase as unknown as { from(n: string): T }).from("work_orders");
  try {
    const { data, error } = await t.select((await hasAiColumns()) ? "block_id,status,reports_hash,ai_model" : "block_id,status,reports_hash").eq("ward", AREA_ID);
    if (error) return; // 003_plan.sql not applied yet
    const rows = new Map((data ?? []).map((r) => [r.block_id, r]));
    // Only write drafts that are missing or stale; never touch blocks already in the plan.
    const todo = drafts.filter((d) => {
      const r = rows.get(d.blockId);
      // Never overwrite an AI draft the server saved, or a block already in the plan.
      return !r || (r.status === "draft" && !r.ai_model && r.reports_hash !== d.hash);
    });
    if (!todo.length) return;
    // Blocks missing from public.blocks (docs/sql/012_new_blocks.sql) would 409 the whole batch.
    const upsertRows = await onlyKnownBlocks(
      todo.map((d) => ({
        block_id: d.blockId,
        ward: AREA_ID,
        status: "draft",
        treatment: d.treatmentLabel,
        line_items: Object.fromEntries(d.estimate.lines.map((l) => [l.key, l.qty])),
        estimate_total: d.estimate.total,
        estimate_low: d.estimate.low,
        estimate_high: d.estimate.high,
        days_on_site: d.daysOnSite,
        work_window: d.window,
        scheduled_label: d.month,
        reports_hash: d.hash,
        is_demo: true,
      })),
    );
    if (!upsertRows.length) return;
    const { error: upsertError } = await t.upsert(upsertRows, { onConflict: "block_id" });
    if (upsertError) console.warn("[drafts] saving drafts failed, kept on this device:", upsertError.message);
  } catch {
    // offline / table missing: local memo covers the demo
  }
}

/** Block that contains a point (for resident reports that aren't in a block's markerIds yet). */
export function blockForPoint(p: { lat: number; lng: number }): Block | undefined {
  return BLOCKS.find((b) => p.lng >= b.bbox[0] && p.lng <= b.bbox[2] && p.lat >= b.bbox[1] && p.lat <= b.bbox[3]);
}

export function blockOfReport(r: Pick<DemoMarker, "id" | "lat" | "lng">): Block | undefined {
  return BLOCKS.find((b) => b.markerIds.includes(r.id)) ?? blockForPoint(r);
}

const GROUP: Partial<Record<Category, string>> = {
  pothole: "road",
  sidewalk: "sidewalk",
  streetlight: "lights",
  trash: "trash",
  rodents: "rats",
  graffiti: "graffiti",
  ice: "ice",
  snow: "snow",
  tree: "trees",
  flooding: "flooding",
};
const PLURAL: Record<string, string> = { sidewalk: "sidewalks", graffiti: "graffiti", trash: "trash", rats: "rats", lights: "lights", road: "road", ice: "ice", snow: "snow", trees: "trees", flooding: "flooding" };

/** "25 open: 17 road, 5 sidewalks, 3 lights" plus the categories in that order (for icons). */
export function openProblems(b: Block): { text: string; categories: Category[] } {
  const entries = (Object.entries(b.reports) as [Category, number][]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const parts = entries.map(([c, n]) => {
    const g = GROUP[c] ?? c;
    return `${n.toLocaleString("en-US")} ${n === 1 ? g : (PLURAL[g] ?? g)}`;
  });
  return { text: `${totalReports(b).toLocaleString("en-US")} open: ${parts.join(", ")}`, categories: entries.map(([c]) => c) };
}

export function topCategory(b: Block): Category {
  return openProblems(b).categories[0] ?? "pothole";
}
