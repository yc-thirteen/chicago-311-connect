/**
 * Precomputed draft work orders (SPEC §7.3b). Every block with open reports gets ONE draft,
 * computed the first time it's needed and reused until that block's reports change (keyed by a
 * hash of its reports + quantities). The popover and the "See details" panel read the saved draft,
 * so they open instantly, and planning makes 0 AI calls: prices come from the unit cost table
 * (src/lib/ward.ts), never from a model. The draft-work-order AI step (treatment + quantities) is
 * represented by the seeded `block.draft` until that function exists; when it does, it runs here
 * once per block hash and is logged through src/lib/ai.
 *
 * Saved to Supabase work_orders (status 'draft') when the table exists; always memoized locally.
 */
import { supabase } from "@/integrations/supabase/client";
import { WARD } from "./config";
import type { Category, DemoMarker } from "./demo-content";
import { BLOCKS, estimate, totalReports, type Block, type Estimate } from "./ward";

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
  /** Drafted from N resident photos + N City reports. */
  residentPhotos: number;
  cityReports: number;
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
  return {
    blockId: b.id,
    hash: blockHash(b),
    estimate: estimate(b.draft.treatment, b.draft.quantities),
    patch: alt.label.toLowerCase().startsWith("patch") ? alt : null,
    daysOnSite: b.draft.daysOnSite,
    window: b.draft.window,
    month: b.draft.month,
    treatmentLabel: b.draft.treatmentLabel,
    residentPhotos: b.residentPhotos,
    cityReports: b.cityReports,
  };
}

/** The saved draft for a block (computed once per reports hash). */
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
    select(c: string): { eq(c: string, v: number): PromiseLike<{ data: { block_id: string; status: string; reports_hash: string | null }[] | null; error: { message: string } | null }> };
    upsert(rows: Record<string, unknown>[], o: { onConflict: string }): PromiseLike<{ error: { message: string } | null }>;
  };
  const t = (supabase as unknown as { from(n: string): T }).from("work_orders");
  try {
    const { data, error } = await t.select("block_id,status,reports_hash").eq("ward", WARD);
    if (error) return; // 003_plan.sql not applied yet
    const rows = new Map((data ?? []).map((r) => [r.block_id, r]));
    // Only write drafts that are missing or stale; never touch blocks already in the plan.
    const todo = drafts.filter((d) => {
      const r = rows.get(d.blockId);
      return !r || (r.status === "draft" && r.reports_hash !== d.hash);
    });
    if (!todo.length) return;
    await t.upsert(
      todo.map((d) => ({
        block_id: d.blockId,
        ward: WARD,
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
      { onConflict: "block_id" },
    );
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
