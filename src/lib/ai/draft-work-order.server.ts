/**
 * draft-work-order + precompute-drafts (SPEC §7.3b, §12.5). Server only.
 *
 * One Sonnet call per block, made ahead of time: on the first console load (precompute) or when a
 * block's open reports change. Clicking a block reads the saved work_orders row, so planning makes
 * 0 AI calls. The model returns treatment + quantities; prices are computed here from unit_costs
 * (+10% contingency, × calibration). Blocks already in the plan or published are never redrafted.
 * Only street work is drafted (AI_DRAFT_TREATMENTS): streetlight, tree and sidewalk projects keep
 * the code estimate and make no AI call.
 */
import { HYDE_PARK_MARKERS, PHOTOS, type DemoPhotoKey } from "@/lib/demo-content";
import { AREA_ID } from "@/lib/config";
import { AI_DRAFT_TREATMENTS, BLOCKS, TREATMENT_LABEL, UNIT_KEYS, estimate, totalReports, type Block, type UnitCostTable, type UnitKey } from "@/lib/blocks";
import { callClaude, parseJsonText } from "./anthropic.server";
import { adminTable } from "./db.server";
import { imageBlocks } from "./images.server";
import { DRAFT_MODEL, DRAFT_TIMEOUT_MS, type AiCallInfo } from "./models";
import {
  DRAFT_JSON_SCHEMA,
  DRAFT_SYSTEM,
  DraftAiSchema,
  UNIT_LIST_BLOCK,
  blockNotes,
  priceDraft,
  type BlockReportNote,
  type PricedDraft,
} from "./draft";
import { runSafetyScore } from "./safety-score.server";

/** Can draft-work-order draft this block? (street resurfacing, patching, curb ramps) */
export const isAiDraftable = (b: Block) => AI_DRAFT_TREATMENTS.includes(b.draft.treatment);

export type DraftResponse = {
  block_id: string;
  /** "saved" = a current AI draft already existed (no call); "fallback" = the formula estimate. */
  source: "ai" | "saved" | "fallback";
  fallback_reason: string | null;
  draft: (PricedDraft & { model: string; draftedAt: string }) | null;
  call: AiCallInfo | null;
  photos_sent: number;
};

type ReportRow = {
  id: string;
  demo_key: string | null;
  category: string;
  status: string;
  title: string | null;
  crew_note: string | null;
  neighbors: number | null;
  lat: number;
  lng: number;
  photo_url: string | null;
  parent_id: string | null;
  kind: string | null;
  safety_score?: number | null;
};

type WorkOrderRow = {
  block_id: string;
  status: string | null;
  ai_model: string | null;
  ai_reports_hash: string | null;
};

function fnv(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

const inBlock = (b: Block, p: { lat: number; lng: number }) =>
  p.lng >= b.bbox[0] && p.lng <= b.bbox[2] && p.lat >= b.bbox[1] && p.lat <= b.bbox[3];

/** Open parent reports on a block (seeded markers + app rows), the inputs the draft depends on. */
export function openReportsIn(b: Block, rows: ReportRow[]): ReportRow[] {
  return rows.filter(
    (r) =>
      !r.parent_id &&
      r.status !== "verified_fixed" &&
      r.kind !== "road_work" &&
      ((r.demo_key && b.markerIds.includes(r.demo_key)) || inBlock(b, r)),
  );
}

/**
 * The draft is regenerated only when this changes: which open reports are on the block, their
 * status and category. A +1 alone doesn't trigger a new (paid) draft.
 */
export function reportsHash(b: Block, open: ReportRow[]): string {
  const key = open.map((r) => `${r.demo_key ?? r.id}:${r.status}:${r.category}`).sort();
  return fnv(JSON.stringify([b.id, b.reports, key]));
}

function photoSrcs(b: Block, open: ReportRow[]): string[] {
  const keys: DemoPhotoKey[] = [];
  for (const id of b.markerIds) {
    const m = HYDE_PARK_MARKERS.find((x) => x.id === id);
    if (m?.photo) keys.push(m.photo);
    // The hero's neighbors added their own photos of the same pothole.
    if (m?.status === "disputed") keys.push("neighbor1", "neighbor2", "neighbor3");
  }
  const demo = keys.map((k) => PHOTOS[k].src);
  const uploaded = open.map((r) => r.photo_url).filter((u): u is string => !!u && /^https?:\/\//.test(u));
  return [...demo, ...uploaded];
}

async function loadReports(): Promise<ReportRow[] | null> {
  const t = await adminTable("reports");
  if (!t) return null;
  const { data, error } = await t
    .select<ReportRow[]>("id,demo_key,category,status,title,crew_note,neighbors,lat,lng,photo_url,parent_id,kind,safety_score")
    .eq("city_id", "chicago");
  return error ? null : (data ?? []);
}

async function loadUnitCosts(): Promise<UnitCostTable | undefined> {
  const t = await adminTable("unit_costs");
  if (!t) return undefined;
  const { data, error } = await t.select<{ item: string; unit_cost: number | string }[]>("item,unit_cost");
  if (error || !data) return undefined;
  const out: UnitCostTable = {};
  for (const r of data) if ((UNIT_KEYS as string[]).includes(r.item)) out[r.item as UnitKey] = Number(r.unit_cost);
  return out;
}

async function loadWorkOrders(): Promise<Map<string, WorkOrderRow>> {
  const t = await adminTable("work_orders");
  if (!t) return new Map();
  const { data, error } = await t.select<WorkOrderRow[]>("block_id,status,ai_model,ai_reports_hash").eq("ward", AREA_ID);
  return error || !data ? new Map() : new Map(data.map((r) => [r.block_id, r]));
}

function needsDraft(row: WorkOrderRow | undefined, hash: string) {
  if (row && row.status && row.status !== "draft") return false; // in the plan: keep what staff chose
  return !row?.ai_model || row.ai_reports_hash !== hash;
}

export async function runDraftWorkOrder(
  input: { block_id: string },
  ctx: { origins: string[]; rows?: ReportRow[] | null; unitCosts?: UnitCostTable | undefined; workOrders?: Map<string, WorkOrderRow> },
): Promise<DraftResponse> {
  const block = BLOCKS.find((b) => b.id === input.block_id);
  const none = (reason: string, call: AiCallInfo | null = null, photos = 0): DraftResponse => ({
    block_id: input.block_id,
    source: "fallback",
    fallback_reason: reason,
    draft: null,
    call,
    photos_sent: photos,
  });
  if (!block) return none("unknown_block");
  if (!isAiDraftable(block)) return none("formula_only");

  const rows = ctx.rows !== undefined ? ctx.rows : await loadReports();
  const open = openReportsIn(block, rows ?? []);
  if (totalReports(block) === 0 && open.length === 0) return none("no_open_reports");
  const hash = reportsHash(block, open);
  const workOrders = ctx.workOrders ?? (await loadWorkOrders());
  if (!needsDraft(workOrders.get(block.id), hash)) {
    return { block_id: block.id, source: "saved", fallback_reason: null, draft: null, call: null, photos_sent: 0 };
  }

  const notes: BlockReportNote[] = open.map((r) => ({
    title: r.title,
    crew_note: r.crew_note,
    category: r.category,
    status: r.status,
    neighbors: r.neighbors ?? 1,
  }));
  const images = await imageBlocks(photoSrcs(block, open), ctx.origins, 6);
  const res = await callClaude({
    fn: "draft-work-order",
    reportId: null,
    model: DRAFT_MODEL,
    maxTokens: 8000,
    effort: "low",
    timeoutMs: DRAFT_TIMEOUT_MS,
    schema: DRAFT_JSON_SCHEMA,
    // Prompt caching: instructions + unit list are identical for every block.
    system: [
      { type: "text", text: DRAFT_SYSTEM },
      { type: "text", text: UNIT_LIST_BLOCK, cache_control: { type: "ephemeral" } },
    ],
    content: [
      ...images,
      { type: "text", text: `${blockNotes(block, notes)}\nPhotos attached: ${images.length}.` },
    ],
  });
  if (!res.ok) return none(res.error, res.call, images.length);
  const parsed = DraftAiSchema.safeParse(parseJsonText(res.text));
  if (!parsed.success) return none("invalid_json", res.call, images.length);

  const unitCosts = ctx.unitCosts ?? (await loadUnitCosts());
  const priced = priceDraft(parsed.data, unitCosts);
  if (priced.estimate.total <= 0) return none("zero_estimate", res.call, images.length);
  const draftedAt = new Date().toISOString();

  const t = await adminTable("work_orders");
  if (t) {
    await t.upsert(
      {
        block_id: block.id,
        ward: AREA_ID,
        status: "draft",
        treatment: priced.treatmentLabel,
        line_items: priced.quantities,
        estimate_total: priced.estimate.total,
        estimate_low: priced.estimate.low,
        estimate_high: priced.estimate.high,
        days_on_site: priced.daysOnSite,
        work_window: block.draft.window,
        scheduled_label: block.draft.month,
        ai_model: DRAFT_MODEL,
        ai_treatment: priced.treatment,
        ai_rationale: priced.rationale,
        ai_alternative: priced.alternative,
        ai_reports_hash: hash,
        drafted_at: draftedAt,
        is_demo: true,
      },
      { onConflict: "block_id" },
    );
  }
  return {
    block_id: block.id,
    source: "ai",
    fallback_reason: null,
    draft: { ...priced, model: DRAFT_MODEL, draftedAt },
    call: res.call,
    photos_sent: images.length,
  };
}

export type PrecomputeSummary = {
  blocks: number;
  drafted: string[];
  saved: string[];
  failed: { block_id: string; reason: string }[];
  safety_scored: string[];
  calls: AiCallInfo[];
};

/**
 * Draft every block with open reports that lacks a current AI draft, and score any report that has
 * no safety score yet (the seeded demo reports). Idempotent: a second run makes 0 calls.
 * Two blocks at a time keeps the burst small.
 */
export async function runPrecomputeDrafts(ctx: { origins: string[] }): Promise<PrecomputeSummary> {
  const [rows, unitCosts, workOrders] = await Promise.all([loadReports(), loadUnitCosts(), loadWorkOrders()]);
  const summary: PrecomputeSummary = { blocks: 0, drafted: [], saved: [], failed: [], safety_scored: [], calls: [] };
  const targets = BLOCKS.filter((b) => isAiDraftable(b) && (totalReports(b) > 0 || openReportsIn(b, rows ?? []).length > 0));
  summary.blocks = targets.length;

  for (let i = 0; i < targets.length; i += 2) {
    const batch = targets.slice(i, i + 2);
    const results = await Promise.all(
      batch.map((b) => runDraftWorkOrder({ block_id: b.id }, { origins: ctx.origins, rows, unitCosts, workOrders })),
    );
    for (const r of results) {
      if (r.call) summary.calls.push(r.call);
      if (r.source === "ai") summary.drafted.push(r.block_id);
      else if (r.source === "saved") summary.saved.push(r.block_id);
      else summary.failed.push({ block_id: r.block_id, reason: r.fallback_reason ?? "unknown" });
    }
  }

  // Safety signal for reports created before it existed (the seeded demo rows).
  for (const r of (rows ?? []).filter((x) => !x.parent_id && x.safety_score == null).slice(0, 25)) {
    const s = await runSafetyScore({ report_id: r.id });
    if (s.call) summary.calls.push(s.call);
    if (s.source === "ai") summary.safety_scored.push(r.demo_key ?? r.id);
  }
  return summary;
}

/** The formula estimate a block falls back to (for tests and the UI's "no AI draft yet" state). */
export function formulaDraft(b: Block) {
  return { treatmentLabel: TREATMENT_LABEL[b.draft.treatment], estimate: estimate(b.draft.treatment, b.draft.quantities) };
}
