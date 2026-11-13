/**
 * Browser helpers for the AI features (SPEC §7.8). Browser APIs are touched only inside these
 * functions (called from event handlers/effects) and the useSyncExternalStore subscription.
 *
 * Calls per report in the demo: intake (analyze-photo) = 1, a +1 = 0, "Why is this urgent?" = 1 on
 * the first click and 0 after (cached until the report's priority inputs change). Ranking = 0.
 */
import { useSyncExternalStore } from "react";
import { priorityBrief } from "@/server-fns/priority-brief.functions";
import { priorityHash, type PriorityInput, type PriorityResult } from "@/lib/priority";
import { fallbackBrief, type PriorityBriefInput } from "./brief";
import type { AiCallInfo, AiFunctionName } from "./models";
import type { VerifyDemoPhoto } from "./verify";

const BRIEFS_KEY = "fix311.briefs.v1";
const CALLS_KEY = "fix311.aiCalls.v1";

type SavedBrief = { hash: string; sentence: string; source: "ai" | "fallback" | "saved"; edited?: boolean };
export type LocalAiCall = { report_id: string; fn: AiFunctionName; ok: boolean; ms: number; at: number };

function readJson<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(window.localStorage.getItem(key) ?? "null") as T) ?? fallback;
  } catch {
    return fallback;
  }
}

/* ---------- AI call log (device copy; the server also writes ai_calls) ---------- */

let callsCache: LocalAiCall[] | null = null;
const callListeners = new Set<() => void>();
const EMPTY_CALLS: LocalAiCall[] = [];

function readCalls() {
  if (!callsCache) callsCache = readJson<LocalAiCall[]>(CALLS_KEY, []);
  return callsCache;
}

/** Record an AI call a server function reported back (call === null means none was made). */
export function recordAiCall(reportId: string, call: AiCallInfo | null) {
  if (!call) return;
  callsCache = [...readCalls(), { report_id: reportId, fn: call.fn, ok: call.ok, ms: call.ms, at: Date.now() }].slice(-500);
  window.localStorage.setItem(CALLS_KEY, JSON.stringify(callsCache));
  callListeners.forEach((l) => l());
  void refreshToday();
}

export type AiCallCounts = Record<string, { total: number; byFn: Partial<Record<AiFunctionName, number>> }>;

export function countCalls(calls: LocalAiCall[]): AiCallCounts {
  const out: AiCallCounts = {};
  for (const c of calls) {
    const row = (out[c.report_id] ??= { total: 0, byFn: {} });
    row.total += 1;
    row.byFn[c.fn] = (row.byFn[c.fn] ?? 0) + 1;
  }
  return out;
}

/** Live AI call log for this device. SSR snapshot is empty. */
export function useAiCalls(): LocalAiCall[] {
  return useSyncExternalStore(
    (l) => {
      callListeners.add(l);
      return () => callListeners.delete(l);
    },
    readCalls,
    () => EMPTY_CALLS,
  );
}

/** Per-report counts from the ai_call_stats view (raw ai_calls rows are server-only) (empty if 002_priority.sql isn't applied yet). */
export async function fetchAiCallCountsFromDb(): Promise<AiCallCounts> {
  try {
    const { supabase } = await import("@/integrations/supabase/client");
    const table = supabase.from("ai_call_stats" as never) as unknown as {
      select: (cols: string) => Promise<{ data: { report_id: string | null; fn: AiFunctionName; ok: boolean; ms: number }[] | null; error: unknown }>;
    };
    const { data, error } = await table.select("report_id, fn, ok, ms");
    if (error || !data) return {};
    return countCalls(data.filter((r) => r.report_id).map((r) => ({ ...r, report_id: r.report_id!, at: 0 })));
  } catch {
    return {};
  }
}

/* ---------- "Why is this urgent?" ---------- */

export type BriefResult = { sentence: string; source: "saved" | "ai" | "fallback" };

/** A saved sentence for this exact priority state, without calling anything. */
export function savedBrief(input: PriorityInput): BriefResult | null {
  const hit = readJson<Record<string, SavedBrief>>(BRIEFS_KEY, {})[input.id];
  return hit && hit.hash === priorityHash(input) ? { sentence: hit.sentence, source: "saved" } : null;
}

/**
 * Button handler for "Why is this urgent?". Reuses the saved sentence until the report changes;
 * otherwise makes exactly one priority-brief call (server also checks the report row first).
 */
export async function getPriorityBrief(
  ranked: PriorityResult & { input: PriorityInput },
  meta: { title: string; address: string },
): Promise<BriefResult> {
  const saved = savedBrief(ranked.input);
  if (saved) return saved;
  const hash = priorityHash(ranked.input);
  const res = await priorityBrief({
    data: {
      report_id: ranked.id,
      hash,
      title: meta.title,
      address: meta.address,
      score: ranked.score,
      urgent: ranked.urgent,
      urgent_rules: ranked.urgentRules,
      reasons: ranked.reasons,
    },
  });
  recordAiCall(ranked.id, res.call);
  if (res.source !== "fallback") {
    const all = readJson<Record<string, SavedBrief>>(BRIEFS_KEY, {});
    all[ranked.id] = { hash, sentence: res.sentence, source: res.source };
    window.localStorage.setItem(BRIEFS_KEY, JSON.stringify(all));
  }
  return { sentence: res.sentence, source: res.source };
}

/* ---------- "Why is this urgent?" for a repair project (Government Console work order) ---------- */

export type ProjectBriefResult = BriefResult & { edited: boolean };

/** The saved sentence for this project's exact priority state (projectBriefInput hash), or null. */
export function savedProjectBrief(input: Pick<PriorityBriefInput, "report_id" | "hash">): ProjectBriefResult | null {
  const hit = readJson<Record<string, SavedBrief>>(BRIEFS_KEY, {})[input.report_id];
  return hit && hit.hash === input.hash ? { sentence: hit.sentence, source: "saved", edited: !!hit.edited } : null;
}

/**
 * Button handler for "Why is this urgent?" on a work order. Reuses the saved sentence until the
 * project's urgency facts change; otherwise exactly one priority-brief call (8 s timeout and
 * ai_calls logging on the server). If the AI is unavailable, the formula sentence (not saved, so
 * the next click tries the AI again).
 */
export async function getProjectBrief(input: PriorityBriefInput): Promise<ProjectBriefResult> {
  const saved = savedProjectBrief(input);
  if (saved) return saved;
  try {
    // The server answers within its 8 s AI timeout; this guard keeps the button from ever hanging.
    const res = await Promise.race([
      priorityBrief({ data: input }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 10_000)),
    ]);
    recordAiCall(input.report_id, res.call);
    if (res.source !== "fallback") {
      const all = readJson<Record<string, SavedBrief>>(BRIEFS_KEY, {});
      all[input.report_id] = { hash: input.hash, sentence: res.sentence, source: res.source };
      window.localStorage.setItem(BRIEFS_KEY, JSON.stringify(all));
    }
    return { sentence: res.sentence, source: res.source, edited: false };
  } catch {
    return { sentence: fallbackBrief(input), source: "fallback", edited: false };
  }
}

/** Staff edited the AI sentence: keep their wording for this priority state. */
export function saveEditedProjectBrief(input: Pick<PriorityBriefInput, "report_id" | "hash">, sentence: string, source: BriefResult["source"]) {
  const all = readJson<Record<string, SavedBrief>>(BRIEFS_KEY, {});
  all[input.report_id] = { hash: input.hash, sentence, source: source === "fallback" ? "fallback" : "ai", edited: true };
  window.localStorage.setItem(BRIEFS_KEY, JSON.stringify(all));
}

/* ---------- Safety signal (called by reports-store after a NEW report is saved) ---------- */

/** Fire-and-forget: one safety-score call for a brand-new report. Never call this for a +1. */
export async function requestSafetyScore(reportId: string): Promise<{ score: number | null; source: string } | null> {
  try {
    const { scoreSafety } = await import("@/server-fns/safety-score.functions");
    const res = await scoreSafety({ data: { report_id: reportId } });
    recordAiCall(reportId, res.call);
    return { score: res.score, source: res.source };
  } catch {
    return null;
  }
}

/* ---------- "Still broken" / "It's fixed" photo check ---------- */

const DEVICE_KEY = "fix311.deviceId.v1";

/** A stable anonymous id for this browser (verifications count distinct devices). */
export function deviceId(): string {
  let id = window.localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    window.localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

export type VerificationResult = {
  /** false when the vote wasn't recorded (e.g. too far from the report). */
  accepted: boolean;
  rejectedReason: string | null;
  distanceM: number | null;
  /** false when the server accepted the vote but couldn't save it (the device counts it). */
  stored: boolean;
  /** The AI's read of the photo, or null if the check couldn't run or there was no photo (the vote still counts). */
  ai: { stillVisible: boolean; confidence: number; label: string; chip: string; source: "ai" | "cached" } | null;
  /** The photo for the thread: a ≤ 800 px JPEG data URL, the demo photo URL, or null ("No photo"). */
  photoUrl: string | null;
};

/** A small JPEG data URL (≤ 800 px on the long edge) of the neighbor's photo, for the thread. */
export async function thumbDataUrl(file: File, maxEdge = 800): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL("image/jpeg", 0.72);
  } catch {
    return null;
  }
}

/**
 * Handler for "Still broken" / "It's fixed" (hazards: "Still icy" / "Cleared") after the neighbor
 * picks how to back it up: their own photo (`file`), a demo photo (`demoPhoto`, demo only, no
 * distance check), or no photo (neither: no AI call). Downscales the photo, sends it with the
 * vote, and returns the AI check for an AiChip ("AI: pothole still visible"). Makes at most one AI
 * call (none without a photo, none on a repeat from the same device within 10 minutes).
 */
export async function submitVerification(input: {
  reportId: string;
  verdict: "fixed" | "still_broken";
  file?: File | null | undefined;
  demoPhoto?: VerifyDemoPhoto | null | undefined;
  at: { lat: number; lng: number } | null;
}): Promise<VerificationResult> {
  const [{ photoToBase64 }, { verifyPhoto }, { aiVerifyLabel }, { PHOTOS }] = await Promise.all([
    import("@/components/fix311/live-intake"),
    import("@/server-fns/verify-photo.functions"),
    import("./verify"),
    import("@/lib/demo-content"),
  ]);
  const photo = input.file ? "device" : input.demoPhoto ? "demo" : "none";
  const [img, thumb] = input.file
    ? await Promise.all([photoToBase64(input.file), thumbDataUrl(input.file)])
    : [null, null];
  const res = await verifyPhoto({
    data: {
      report_id: input.reportId,
      verdict: input.verdict,
      photo,
      image_base64: img?.base64 ?? null,
      media_type: img?.mediaType ?? null,
      demo_photo: photo === "demo" ? input.demoPhoto! : null,
      // Only a camera photo carries the phone's position (the server re-checks the 75 m rule).
      lat: photo === "device" ? (input.at?.lat ?? null) : null,
      lng: photo === "device" ? (input.at?.lng ?? null) : null,
      device_id: deviceId(),
    },
  });
  recordAiCall(input.reportId, res.call);
  return {
    accepted: res.accepted,
    rejectedReason: res.rejected_reason,
    distanceM: res.distance_m,
    stored: res.stored,
    ai: res.ai
      ? {
          stillVisible: res.ai.still_visible,
          confidence: res.ai.confidence,
          label: res.ai.label,
          chip: aiVerifyLabel(res.ai)!,
          source: res.ai.source,
        }
      : null,
    photoUrl: photo === "device" ? thumb : photo === "demo" ? PHOTOS[input.demoPhoto!].src : null,
  };
}

/** Public AI evidence per report (counts only; raw verifications are server-only). */
export async function fetchVerificationSummary(): Promise<
  Record<string, { stillVisible: number; notVisible: number; latestLabel: string | null }>
> {
  try {
    const { supabase } = await import("@/integrations/supabase/client");
    const view = supabase.from("verification_ai_summary" as never) as unknown as {
      select: (c: string) => Promise<{
        data: { report_id: string; demo_key: string | null; still_visible_count: number; not_visible_count: number; latest_label: string | null }[] | null;
        error: unknown;
      }>;
    };
    const { data, error } = await view.select("report_id,demo_key,still_visible_count,not_visible_count,latest_label");
    if (error || !data) return {};
    return Object.fromEntries(
      data.map((r) => [r.demo_key ?? r.report_id, { stillVisible: r.still_visible_count, notVisible: r.not_visible_count, latestLabel: r.latest_label }]),
    );
  } catch {
    return {};
  }
}

/* ---------- "AI calls today" (console footer) ---------- */

type TodayState = { count: number | null; label: string; byFn: Partial<Record<AiFunctionName, number>> };
const EMPTY_TODAY: TodayState = { count: null, label: "–", byFn: {} };
let today: TodayState = EMPTY_TODAY;
const todayListeners = new Set<() => void>();
let todayTimer: ReturnType<typeof setInterval> | null = null;

/**
 * Reads the ai_calls_today view (006; counts only, granted to the public). Before 006 is applied
 * the view doesn't exist and ai_calls itself is not publicly readable, so this asks once, with a
 * request that can't fail, whether 006 is in, and stays at "–" until it is (QA-D #24).
 */
async function refreshToday() {
  try {
    const { hasAiColumns } = await import("@/lib/drafts");
    if (!(await hasAiColumns())) return;
    const { supabase } = await import("@/integrations/supabase/client");
    const view = supabase.from("ai_calls_today" as never) as unknown as {
      select: (c: string) => { maybeSingle: () => Promise<{ data: Record<string, number> | null; error: unknown }> };
    };
    const { data, error } = await view
      .select("calls,intake_calls,brief_calls,draft_calls,safety_calls,verify_calls")
      .maybeSingle();
    if (error || !data) return;
    const count = Number(data["calls"] ?? 0);
    today = {
      count,
      label: count.toLocaleString("en-US"),
      byFn: {
        "analyze-photo": Number(data["intake_calls"] ?? 0),
        "priority-brief": Number(data["brief_calls"] ?? 0),
        "draft-work-order": Number(data["draft_calls"] ?? 0),
        "safety-score": Number(data["safety_calls"] ?? 0),
        "verify-photo": Number(data["verify_calls"] ?? 0),
      },
    };
    todayListeners.forEach((l) => l());
  } catch {
    // view not created yet (006 not applied): keep the placeholder
  }
}

/** Module-level subscribe: a stable identity, so React subscribes once (not on every render). */
function subscribeToday(l: () => void) {
  todayListeners.add(l);
  if (!todayTimer) {
    void refreshToday();
    todayTimer = setInterval(() => void refreshToday(), 30_000);
    window.addEventListener("focus", refreshToday);
  }
  return () => {
    todayListeners.delete(l);
    if (!todayListeners.size && todayTimer) {
      clearInterval(todayTimer);
      todayTimer = null;
      window.removeEventListener("focus", refreshToday);
    }
  };
}

/**
 * AI calls made today (America/Chicago), for the console footer: { count, label, byFn }.
 * Reads the ai_calls_today view (counts only); refreshes every 30 s and on tab focus. SSR: "–".
 */
export function useAiCallsToday(): TodayState {
  return useSyncExternalStore(subscribeToday, () => today, () => EMPTY_TODAY);
}

/** Refresh the counter right after this device made an AI call (instead of waiting 30 s). */
export function nudgeAiCallsToday() {
  if (typeof window !== "undefined") void refreshToday();
}
