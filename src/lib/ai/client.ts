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
import type { AiCallInfo, AiFunctionName } from "./models";

const BRIEFS_KEY = "fix311.briefs.v1";
const CALLS_KEY = "fix311.aiCalls.v1";

type SavedBrief = { hash: string; sentence: string; source: "ai" | "fallback" | "saved" };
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
