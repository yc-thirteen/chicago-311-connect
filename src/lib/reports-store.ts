/**
 * One source of truth for reports on BOTH map modes (resident and city).
 *
 * Sources, merged in this order:
 *   1. Seeds        HYDE_PARK_MARKERS (demo, always present, carry photos and segments)
 *   2. Device       reports made in this browser (src/lib/my-reports.ts, localStorage)
 *   3. Remote       rows from the Supabase `reports` table, live via realtime
 *
 * Live link between the two platforms:
 *   - Supabase realtime (postgres_changes on public.reports) once docs/sql/001_reports.sql is applied.
 *   - Always-on fallback for the two-tab demo: BroadcastChannel + storage events (my-reports.ts).
 * If the table doesn't exist yet, the Supabase path turns itself off silently.
 *
 * Browser-only work happens on first subscription; SSR gets the seeds.
 */
import { useSyncExternalStore } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { HYDE_PARK_MARKERS, demoNow, type Category, type DemoMarker, type ReportStatus } from "./demo-content";
import { categoryFor } from "./report-categories";
import { recordJoin } from "./comments-store";
import {
  addMyReport,
  getMyReportsServerSnapshot,
  getMyReportsSnapshot,
  onRemoteMyReport,
  simulatedSrNumber,
  subscribeMyReports,
  type MyReport,
} from "./my-reports";

export type ReportSource = "demo" | "photo" | "voice" | "shortcut" | "imported_311";

export type Report = DemoMarker & {
  createdAt: number;
  source: ReportSource;
  srNumber?: string;
  parentId?: string;
  /** +1s added on top of the seeded neighbor count (device + remote). */
  plusOnes: number;
  isDemo: boolean;
  /** Made on this device. */
  mine: boolean;
  /** This device added a +1. */
  joined: boolean;
  /** 0–1 "safety risk to people" from safety-score (null until scored). Priority's danger input. */
  safetyScore?: number | null;
  safetyReason?: string | null;
  /** This device's "Still broken" / "It's fixed" vote (hazards: "Still icy" / "Cleared"), if any. */
  myVerification?: MyVerification | undefined;
};

export type MyVerification = {
  reportId: string;
  verdict: "fixed" | "still_broken";
  /** How the vote was backed: the neighbor's photo, the demo photo, or "No photo". */
  photo: "device" | "demo" | "none";
  /** The AI check's label (with source), when it ran. */
  aiLabel?: string | null | undefined;
  aiSource?: "ai" | "cached" | null | undefined;
  /** Saved in the shared database (false = counted on this device only). */
  stored: boolean;
  at: number;
};

export type SubmitInput = {
  category: Category;
  title: string;
  address: string;
  lat: number;
  lng: number;
  hazard?: boolean | undefined;
  srNumber?: string | undefined;
  /** Crew note from the AI intake (or the resident); read by safety-score. */
  crewNote?: string | undefined;
};

const DAY = 86_400_000;

/** createdAt within the last 24 h. */
export function isNew(r: Pick<Report, "createdAt">, now = Date.now()) {
  return now - r.createdAt < DAY;
}

// ---------------------------------------------------------------------------
// Remote (Supabase). The generated types have no tables until the SQL is applied, so the
// table access goes through a narrow untyped view of the client.
// ---------------------------------------------------------------------------

type Row = {
  id: string;
  category: string;
  kind: string | null;
  status: ReportStatus;
  lat: number;
  lng: number;
  title: string | null;
  address: string | null;
  segment: [number, number][] | null;
  source: ReportSource;
  city_sr_number: string | null;
  parent_id: string | null;
  plus_ones: number | null;
  neighbors: number | null;
  until_label: string | null;
  demo_key: string | null;
  is_demo: boolean | null;
  created_at: string;
  safety_score?: number | null;
  safety_reason?: string | null;
};
type PgError = { code?: string; message: string } | null;
type UntypedTable = {
  select(cols: string): { eq(col: string, v: string): { order(col: string, o: { ascending: boolean }): PromiseLike<{ data: Row[] | null; error: PgError }> } };
  insert(row: Record<string, unknown>): PromiseLike<{ error: PgError }>;
};
const table = (name: string) => (supabase as unknown as { from(t: string): UntypedTable }).from(name);

let remoteRows: Row[] = [];
let remoteState: "idle" | "loading" | "live" | "off" = "idle";
let channel: RealtimeChannel | null = null;

function upsertRow(row: Row) {
  remoteRows = [row, ...remoteRows.filter((r) => r.id !== row.id)];
}

async function startRemote() {
  if (remoteState !== "idle") return;
  remoteState = "loading";
  try {
    const { data, error } = await table("reports").select("*").eq("city_id", "chicago").order("created_at", { ascending: false });
    if (error) throw error;
    remoteRows = data ?? [];
    remoteState = "live";
    changed();
    channel = supabase
      .channel("fix311-reports")
      .on("postgres_changes", { event: "*", schema: "public", table: "reports" }, (payload) => {
        if (payload.eventType === "DELETE") {
          const old = payload.old as Partial<Row>;
          remoteRows = remoteRows.filter((r) => r.id !== old.id);
        } else {
          const row = payload.new as Row;
          const fresh = payload.eventType === "INSERT" && !remoteRows.some((r) => r.id === row.id);
          upsertRow(row);
          if (fresh && !getMyReportsSnapshot().some((m) => m.id === row.id)) markArrived(row.parent_id ?? row.id);
        }
        changed();
      })
      .subscribe();
  } catch {
    // Table not created yet (PGRST205 / 404), env missing, or offline: the local path covers the demo.
    remoteState = "off";
  }
}

async function insertRemote(row: Record<string, unknown>): Promise<boolean> {
  if (remoteState !== "live") return false;
  // Hackathon rule: nothing is filed with the real 311, so every app-created row is demo data.
  // One query (delete ... where is_demo) resets the shared database before judging.
  const { error } = await table("reports").insert({ city_id: "chicago", ...row, is_demo: true });
  if (error) console.warn("[reports-store] insert failed, kept on device:", error.message);
  return !error;
}

// ---------------------------------------------------------------------------
// Last inserted (one-shot drop-in pulse on the other map)
// ---------------------------------------------------------------------------

let lastInserted: { id: string; at: number } | null = null;
const pulseListeners = new Set<() => void>();
function markArrived(id: string) {
  lastInserted = { id, at: Date.now() };
  pulseListeners.forEach((l) => l());
}

/** Id of the report that most recently arrived from the other tab / another device. */
export function useLastInsertedId(): string | null {
  return useSyncExternalStore(
    (l) => {
      ensureStarted();
      pulseListeners.add(l);
      return () => {
        pulseListeners.delete(l);
      };
    },
    () => lastInserted?.id ?? null,
    () => null,
  );
}

// ---------------------------------------------------------------------------
// This device's verification votes (localStorage, cross-tab via the storage event).
// The public can't read the verifications table (004), so the device remembers its own vote:
// it updates the tracker and the neighbor count right away, and counts a vote the database
// couldn't save yet (no-photo votes before docs/sql/008_verify_no_photo.sql).
// ---------------------------------------------------------------------------

const VERIFY_KEY = "fix311.myVerifications.v1";
let myVerifications: MyVerification[] | null = null;

function readVerifications(): MyVerification[] {
  if (myVerifications) return myVerifications;
  if (typeof window === "undefined") return [];
  try {
    myVerifications = JSON.parse(window.localStorage.getItem(VERIFY_KEY) ?? "[]") as MyVerification[];
  } catch {
    myVerifications = [];
  }
  return myVerifications;
}

/** Remember this device's vote on a report (the latest vote per report wins). Call from handlers. */
export function addMyVerification(v: MyVerification) {
  myVerifications = [v, ...readVerifications().filter((x) => x.reportId !== v.reportId)].slice(0, 50);
  try {
    window.localStorage.setItem(VERIFY_KEY, JSON.stringify(myVerifications));
  } catch {
    // storage full or blocked: the vote still shows in this tab
  }
  changed();
}

// ---------------------------------------------------------------------------
// Merge
// ---------------------------------------------------------------------------

// Seeds are rebuilt when the demo clock moves to the next hour (their times derive from it), so
// the server render and the browser's first render use the same times. See demoNow().
let seedsAnchor = -1;
let seedsCache: Report[] = [];
function seeds(): Report[] {
  const anchor = demoNow();
  if (anchor === seedsAnchor) return seedsCache;
  seedsAnchor = anchor;
  seedsCache = HYDE_PARK_MARKERS.map((m) => ({
    ...m,
    createdAt: m.createdAt ?? anchor,
    source: "demo",
    plusOnes: 0,
    isDemo: true,
    mine: false,
    joined: false,
  }));
  return seedsCache;
}

function ageLabel(createdAt: number, now: number) {
  const mins = Math.max(0, Math.round((now - createdAt) / 60_000));
  if (mins < 2) return "now";
  if (mins < 60) return `${mins}m`;
  const h = Math.round(mins / 60);
  return h < 24 ? `${h}h` : `${Math.round(h / 24)}d`;
}

function fromDevice(x: MyReport, now: number): Report {
  return {
    id: x.id,
    category: x.category,
    status: "reported",
    lat: x.lat,
    lng: x.lng,
    age: ageLabel(x.createdAt, now),
    title: x.title,
    address: x.address,
    neighbors: 0,
    ...(x.hazard ? { hazard: true } : {}),
    photo: categoryFor(x.category)?.photo ?? "tilePothole",
    createdAt: x.createdAt,
    source: "photo",
    srNumber: x.srNumber,
    plusOnes: 0,
    isDemo: false,
    mine: true,
    joined: false,
  };
}

function fromRow(r: Row, now: number): Report {
  const createdAt = Date.parse(r.created_at) || now;
  const category = r.category as Category;
  return {
    id: r.id,
    category,
    status: r.status,
    lat: r.lat,
    lng: r.lng,
    age: ageLabel(createdAt, now),
    title: r.title ?? categoryFor(category)?.title ?? "Report",
    address: r.address ?? "",
    neighbors: r.neighbors ?? 0,
    ...(category === "ice" || category === "snow" || category === "flooding" ? { hazard: true } : {}),
    ...(r.segment ? { segment: r.segment } : {}),
    ...(r.kind === "road_work" ? { kind: "road_work" as const } : {}),
    ...(r.until_label ? { until: r.until_label } : {}),
    photo: categoryFor(category)?.photo ?? "tilePothole",
    createdAt,
    source: r.source,
    ...(r.city_sr_number ? { srNumber: r.city_sr_number } : {}),
    plusOnes: r.plus_ones ?? 0,
    isDemo: !!r.is_demo,
    mine: false,
    joined: false,
    ...(r.safety_score != null ? { safetyScore: Number(r.safety_score), safetyReason: r.safety_reason ?? null } : {}),
  };
}

let snapshot: Report[] = [];
let snapshotSeeds: Report[] | null = null;
let deviceRef: MyReport[] | null = null;
let remoteVersion = -1;
let version = 0;

function compute(): Report[] {
  const device = getMyReportsSnapshot();
  const SEEDS = seeds();
  if (device === deviceRef && remoteVersion === version && SEEDS === snapshotSeeds) return snapshot;
  deviceRef = device;
  remoteVersion = version;
  snapshotSeeds = SEEDS;
  const now = Date.now();

  const byId = new Map<string, Report>();
  for (const s of SEEDS) byId.set(s.id, { ...s });

  // Remote rows: seeded rows (demo_key) update their seed; +1 child rows count toward the parent.
  const seedKeyToId = new Map(SEEDS.map((s) => [s.id, s.id]));
  const remoteChildren: Row[] = [];
  for (const row of remoteRows) {
    if (row.parent_id) {
      remoteChildren.push(row);
      continue;
    }
    const seedId = row.demo_key ? seedKeyToId.get(row.demo_key) : undefined;
    if (seedId) {
      const s = byId.get(seedId)!;
      byId.set(seedId, {
        ...s,
        status: row.status,
        neighbors: row.neighbors ?? s.neighbors,
        plusOnes: s.plusOnes + (row.plus_ones ?? 0),
        ...(row.safety_score != null ? { safetyScore: Number(row.safety_score), safetyReason: row.safety_reason ?? null } : {}),
      });
    } else {
      byId.set(row.id, fromRow(row, now));
    }
  }
  // Remote +1 rows point at a uuid; seeded parents are matched through their demo_key.
  const uuidToSeed = new Map(remoteRows.filter((r) => r.demo_key).map((r) => [r.id, r.demo_key!]));

  // Device reports: new ones become reports (unless the same id came back from Supabase).
  for (const d of device) {
    if (d.kind === "new" && !byId.has(d.id)) byId.set(d.id, fromDevice(d, now));
    else if (d.kind === "new") byId.set(d.id, { ...byId.get(d.id)!, mine: true });
  }
  const deviceChildIds = new Set(device.filter((d) => d.kind === "plus_one").map((d) => d.id));
  for (const d of device) {
    if (d.kind !== "plus_one" || !d.parentId) continue;
    const p = byId.get(d.parentId);
    if (p) byId.set(p.id, { ...p, plusOnes: p.plusOnes + 1, joined: true });
  }
  for (const c of remoteChildren) {
    if (deviceChildIds.has(c.id)) continue; // already counted from this device
    const parentId = uuidToSeed.get(c.parent_id!) ?? c.parent_id!;
    const p = byId.get(parentId);
    if (p) byId.set(p.id, { ...p, plusOnes: p.plusOnes + 1 });
  }

  // This device's votes: you're on the report now (+1 unless you already joined or reported it),
  // and your vote moves the tracker: on a City-complete report "Still broken" disputes it and
  // "It's fixed" confirms it; on a hazard "Cleared" clears it. A disputed report stays disputed.
  for (const v of readVerifications()) {
    const r = byId.get(v.reportId);
    if (!r) continue;
    const counted = r.joined || r.mine;
    const status: ReportStatus =
      r.status === "city_complete"
        ? v.verdict === "fixed"
          ? "verified_fixed"
          : "disputed"
        : r.hazard && v.verdict === "fixed"
          ? "verified_fixed"
          : r.status;
    byId.set(r.id, { ...r, status, myVerification: v, joined: true, plusOnes: r.plusOnes + (counted ? 0 : 1) });
  }

  snapshot = [...byId.values()]
    .map((r) => ({ ...r, neighbors: r.neighbors + r.plusOnes }))
    .sort((a, b) => b.createdAt - a.createdAt);
  return snapshot;
}

const listeners = new Set<() => void>();
function changed() {
  version++;
  listeners.forEach((l) => l());
}

let started = false;
function ensureStarted() {
  if (started || typeof window === "undefined") return;
  started = true;
  void startRemote();
  window.addEventListener("storage", (e) => {
    if (e.key !== VERIFY_KEY) return;
    myVerifications = null;
    changed();
  });
  onRemoteMyReport((r) => markArrived(r.kind === "plus_one" && r.parentId ? r.parentId : r.id));
}

function subscribe(l: () => void) {
  ensureStarted();
  listeners.add(l);
  const off = subscribeMyReports(l);
  return () => {
    listeners.delete(l);
    off();
  };
}

/** Every report for the map, newest first. Neighbor counts include +1s. SSR returns the seeds. */
export function useReports(): Report[] {
  return useSyncExternalStore(subscribe, compute, () => (getMyReportsServerSnapshot(), seeds()));
}

/** Current snapshot outside React (event handlers). */
export function getReports(): Report[] {
  ensureStarted();
  return compute();
}

/** Whether the live Supabase link is on (for a small "Live" indicator). */
export function useRemoteLive(): boolean {
  return useSyncExternalStore(subscribe, () => remoteState === "live", () => false);
}

// ---------------------------------------------------------------------------
// Writes (call from event handlers)
// ---------------------------------------------------------------------------

/** File a new report: device copy now (instant, cross-tab), Supabase row if the table exists. */
export function submitReport(input: SubmitInput): Report {
  const id = crypto.randomUUID();
  const sr = input.srNumber ?? simulatedSrNumber();
  const createdAt = Date.now();
  addMyReport({
    id,
    kind: "new",
    category: input.category,
    title: input.title,
    address: input.address,
    lat: input.lat,
    lng: input.lng,
    srNumber: sr,
    neighbors: 0,
    createdAt,
    ...(input.hazard ? { hazard: true } : {}),
  });
  void insertRemote({
    id,
    category: input.category,
    title: input.title,
    address: input.address,
    lat: input.lat,
    lng: input.lng,
    source: "photo",
    status: "reported",
    // No city_sr_number: the database's insert policy reserves it for the City/server (the
    // simulated SR number stays on the device). Sending it made every new report fail to save.
    ...(input.crewNote ? { crew_note: input.crewNote.slice(0, 1000) } : {}),
    ...(input.hazard ? { expires_at: new Date(createdAt + 6 * 3_600_000).toISOString() } : {}),
  }).then((saved) => {
    // Safety signal: one AI call for a NEW report, after it's saved. A +1 never comes here.
    if (saved) void import("./ai/client").then(({ requestSafetyScore }) => requestSafetyScore(id));
  });
  return compute().find((r) => r.id === id)!;
}

/** Join an existing report as a +1 (merged child, SPEC §9.1 parent_id). No-op if this device is already on it. */
export function addPlusOne(reportId: string) {
  const parent = compute().find((r) => r.id === reportId);
  // One phone counts once: no second +1 after this device reported, joined or voted on it.
  if (!parent || parent.joined || parent.mine) return;
  const id = crypto.randomUUID();
  addMyReport({
    id,
    kind: "plus_one",
    parentId: reportId,
    category: parent.category,
    title: parent.title,
    address: parent.address,
    lat: parent.lat,
    lng: parent.lng,
    srNumber: parent.srNumber ?? simulatedSrNumber(),
    neighbors: parent.neighbors + 1,
    createdAt: Date.now(),
  });
  // Shows as a compact "… joined, N neighbors now" event in the report's thread.
  recordJoin({ reportId, neighborsNow: parent.neighbors + 1 });
  // Seeded parents live in Supabase under a uuid; find it through demo_key.
  const parentUuid = remoteRows.find((r) => r.demo_key === reportId)?.id ?? (remoteRows.some((r) => r.id === reportId) ? reportId : null);
  if (parentUuid) {
    void insertRemote({ id, parent_id: parentUuid, category: parent.category, lat: parent.lat, lng: parent.lng, source: "photo", status: parent.status });
  }
}
