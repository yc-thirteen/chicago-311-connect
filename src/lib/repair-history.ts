/**
 * Completed City repairs, 2024–2026 (Simulated history). CONTRACT by the orchestrator:
 *   - Subagent J owns this file: it implements the deterministic seed (~400 jobs), the store
 *     (seed + jobs marked completed in the demo, persisted locally and/or via
 *     docs/sql/009_repair_history.sql) and the accuracy math.
 *   - Subagent I (prediction in the work order card, via src/lib/prediction.ts) and Subagent K
 *     (City Report tab) only READ through the exports below. Keep these names and types.
 */

import { useSyncExternalStore } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import * as config from "./config";
import { generateRepairHistory } from "./repair-history-seed";

export type RepairType = "road" | "streetlights" | "trees" | "sidewalks";

export const REPAIR_TYPE_LABEL: Record<RepairType, string> = {
  road: "Road",
  streetlights: "Streetlights",
  trees: "Trees",
  sidewalks: "Sidewalks",
};

export type CompletedRepair = {
  id: string;
  type: RepairType;
  /** Human-readable place, e.g. "S Woodlawn Ave, E 57th–58th St". */
  location: string;
  /** Map grouping for "Most repaired areas" / repeat locations (stable id per block or segment). */
  areaId: string;
  lat: number;
  lng: number;
  crew: string;
  /** Size in the type's main unit (sq yd of pavement, lights, trees, sq ft of sidewalk). */
  size: number;
  sizeUnit: string;
  quantities: Record<string, number>;
  /** ISO dates (yyyy-mm-dd). */
  reportedOn: string;
  startedOn: string;
  completedOn: string;
  predictedCost: number;
  actualCost: number;
  /** Days on site (construction time). */
  predictedDays: number;
  actualDays: number;
  /** Residents confirmed the fix with a photo. */
  verifiedByResidents: boolean;
  /** Date residents verified it (ISO), if they did. */
  verifiedOn?: string | undefined;
  /** "seed" = Simulated history; "demo" = marked completed in this demo session. */
  origin: "seed" | "demo";
};

export type QuarterAccuracy = {
  /** e.g. "2024 Q1" */
  quarter: string;
  /** Mean absolute % error of predicted vs actual cost for jobs completed that quarter. */
  costErrorPct: number;
  /** Mean absolute % error of predicted vs actual days on site. */
  timeErrorPct: number;
  jobs: number;
};

// ---- Store (Subagent J) ----------------------------------------------------------------
//
// history = deterministic seed (src/lib/repair-history-seed.ts, origin "seed")
//         + demo completions ("Mark completed", origin "demo"):
//             - always saved in localStorage and synced across tabs via the storage event;
//             - also read from / inserted into the `repair_history` table when
//               docs/sql/009_repair_history.sql is applied (DB_FEATURES.repairHistory, "auto").
// Browser APIs are touched only in subscriptions and actions, never during render (SSR).

const KEY = "fix311.repairHistory.demo.v1";

type DbMode = "auto" | "mock" | "db";
/** Read defensively: the flag lives in config.ts (orchestrator) and may not exist yet. */
function dbMode(): DbMode {
  const f = (config as { DB_FEATURES?: Record<string, unknown> }).DB_FEATURES?.["repairHistory"];
  return f === "mock" || f === "db" || f === "auto" ? f : "auto";
}

let seedCache: CompletedRepair[] | null = null;
/** The Simulated seed only (stable reference; also the SSR snapshot). */
export function getSeedHistory(): CompletedRepair[] {
  return (seedCache ??= generateRepairHistory());
}

let local: CompletedRepair[] | null = null;
let remote: CompletedRepair[] = [];
let merged: CompletedRepair[] | null = null;
const listeners = new Set<() => void>();

function byCompleted(a: CompletedRepair, b: CompletedRepair) {
  return a.completedOn < b.completedOn
    ? -1
    : a.completedOn > b.completedOn
      ? 1
      : a.id.localeCompare(b.id);
}

function readLocal(): CompletedRepair[] {
  if (local) return local;
  try {
    const raw = typeof window === "undefined" ? null : window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    local = Array.isArray(parsed) ? (parsed as CompletedRepair[]).filter(isRepair) : [];
  } catch {
    local = [];
  }
  return local;
}

function isRepair(r: unknown): r is CompletedRepair {
  const x = r as Partial<CompletedRepair> | null;
  return (
    !!x &&
    typeof x.id === "string" &&
    typeof x.type === "string" &&
    typeof x.actualCost === "number" &&
    typeof x.completedOn === "string"
  );
}

function snapshot(): CompletedRepair[] {
  if (merged) return merged;
  const extra = new Map<string, CompletedRepair>();
  for (const r of readLocal()) extra.set(r.id, r);
  for (const r of remote) extra.set(r.id, r); // the database copy wins
  merged = extra.size
    ? [...getSeedHistory(), ...extra.values()].sort(byCompleted)
    : getSeedHistory();
  return merged;
}

function changed() {
  merged = null;
  listeners.forEach((l) => l());
}

// ---- Database (optional, docs/sql/009_repair_history.sql) -------------------------------

type Row = {
  id: string;
  type: RepairType;
  location: string;
  area_id: string;
  lat: number;
  lng: number;
  crew: string;
  size: number;
  size_unit: string;
  quantities: Record<string, number> | null;
  reported_on: string;
  started_on: string;
  completed_on: string;
  predicted_cost: number;
  actual_cost: number;
  predicted_days: number;
  actual_days: number;
  verified_by_residents: boolean;
  verified_on: string | null;
  origin: "seed" | "demo";
};
type PgError = { code?: string; message: string } | null;
type UntypedTable = {
  select(cols: string): {
    eq(
      c: string,
      v: string,
    ): { limit(n: number): PromiseLike<{ data: Row[] | null; error: PgError }> };
  };
  insert(row: Record<string, unknown>): PromiseLike<{ error: PgError }>;
};
const table = () =>
  (supabase as unknown as { from(t: string): UntypedTable }).from("repair_history");

let remoteState: "idle" | "loading" | "live" | "off" = "idle";
let channel: RealtimeChannel | null = null;

function fromRow(r: Row): CompletedRepair {
  return {
    id: r.id,
    type: r.type,
    location: r.location,
    areaId: r.area_id,
    lat: Number(r.lat),
    lng: Number(r.lng),
    crew: r.crew,
    size: Number(r.size),
    sizeUnit: r.size_unit,
    quantities: r.quantities ?? {},
    reportedOn: r.reported_on.slice(0, 10),
    startedOn: r.started_on.slice(0, 10),
    completedOn: r.completed_on.slice(0, 10),
    predictedCost: Number(r.predicted_cost),
    actualCost: Number(r.actual_cost),
    predictedDays: Number(r.predicted_days),
    actualDays: Number(r.actual_days),
    verifiedByResidents: !!r.verified_by_residents,
    verifiedOn: r.verified_on ? r.verified_on.slice(0, 10) : undefined,
    origin: r.origin,
  };
}

function toRow(r: CompletedRepair): Record<string, unknown> {
  return {
    id: r.id,
    type: r.type,
    location: r.location,
    area_id: r.areaId,
    lat: r.lat,
    lng: r.lng,
    crew: r.crew,
    size: r.size,
    size_unit: r.sizeUnit,
    quantities: r.quantities,
    reported_on: r.reportedOn,
    started_on: r.startedOn,
    completed_on: r.completedOn,
    predicted_cost: r.predictedCost,
    actual_cost: r.actualCost,
    predicted_days: r.predictedDays,
    actual_days: r.actualDays,
    verified_by_residents: r.verifiedByResidents,
    verified_on: r.verifiedOn ?? null,
    origin: "demo",
    // Hackathon rule: every app-created row is demo data.
    is_demo: true,
  };
}

async function startRemote() {
  if (remoteState !== "idle") return;
  if (dbMode() === "mock") {
    remoteState = "off";
    return;
  }
  remoteState = "loading";
  try {
    // Seed rows in the table equal the TS seed (same ids); only demo completions are new here.
    const { data, error } = await table().select("*").eq("origin", "demo").limit(1000);
    if (error) throw error;
    remote = (data ?? []).map(fromRow);
    remoteState = "live";
    changed();
    channel = supabase
      .channel("fix311-repair-history")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "repair_history" },
        (payload) => {
          const row = payload.new as Row;
          if (row?.origin !== "demo") return;
          remote = [...remote.filter((r) => r.id !== row.id), fromRow(row)];
          changed();
        },
      )
      .subscribe();
  } catch (e) {
    // 009_repair_history.sql not applied yet (PGRST205), env missing, or offline: local only.
    if (dbMode() === "db") console.warn("[repair-history] database unavailable:", e);
    remoteState = "off";
  }
}

let started = false;
function ensureStarted() {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    local = null;
    changed();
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

/** All completed repairs (seed + demo completions), oldest first. Reactive. SSR: the seed. */
export function useRepairHistory(): CompletedRepair[] {
  return useSyncExternalStore(subscribe, snapshot, getSeedHistory);
}

/** Non-React access (server fns, tests). On the server: the seed only. */
export function getRepairHistory(): CompletedRepair[] {
  return snapshot();
}

function newId() {
  const c =
    typeof crypto !== "undefined" ? (crypto as Crypto & { randomUUID?: () => string }) : undefined;
  return `demo-${c?.randomUUID ? c.randomUUID() : `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`}`;
}

/** Add a demo completion ("Mark completed": enter actual cost and days). Event handlers only. */
export function addCompletedRepair(r: Omit<CompletedRepair, "id" | "origin">): CompletedRepair {
  ensureStarted();
  const repair: CompletedRepair = { ...r, id: newId(), origin: "demo" };
  local = [...readLocal(), repair];
  try {
    window.localStorage.setItem(KEY, JSON.stringify(local));
  } catch {
    // Private mode / quota: keep it in memory for this tab.
  }
  changed();
  if (remoteState === "live") {
    void table()
      .insert(toRow(repair))
      .then(({ error }) => {
        if (error)
          console.warn("[repair-history] insert failed, kept on this device:", error.message);
      });
  }
  return repair;
}

/** Demo reset: forget this device's demo completions (database rows stay; they are is_demo). */
export function clearDemoCompletions() {
  local = [];
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
  changed();
}

// ---- Accuracy ---------------------------------------------------------------------------

/** "2026-05-14" → "2026 Q2". */
export function quarterOf(iso: string): string {
  return `${iso.slice(0, 4)} Q${Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1}`;
}

/** |predicted − actual| ÷ actual. */
export function absPctError(predicted: number, actual: number): number {
  return actual > 0 ? Math.abs(predicted - actual) / actual : 0;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Accuracy per quarter, COMPUTED from the history (never hard-coded). Oldest first. */
export function accuracyByQuarter(history: CompletedRepair[]): QuarterAccuracy[] {
  const groups = new Map<string, { cost: number; time: number; jobs: number }>();
  for (const r of history) {
    const q = quarterOf(r.completedOn);
    const g = groups.get(q) ?? { cost: 0, time: 0, jobs: 0 };
    g.cost += absPctError(r.predictedCost, r.actualCost);
    g.time += absPctError(r.predictedDays, r.actualDays);
    g.jobs += 1;
    groups.set(q, g);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([quarter, g]) => ({
      quarter,
      costErrorPct: round1((g.cost / g.jobs) * 100),
      timeErrorPct: round1((g.time / g.jobs) * 100),
      jobs: g.jobs,
    }));
}
