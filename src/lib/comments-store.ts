/**
 * Report conversation thread (neighbor comments, verifications, +1s, official replies).
 *
 * Sources, merged per report and sorted by time:
 *   1. Seeds   the hero thread in src/lib/thread-seed.ts (Simulated; always present)
 *   2. Local   messages made in this browser that are not (yet) in the database. Persisted in
 *              localStorage and shared with other tabs through BroadcastChannel + storage events,
 *              so the two-tab demo (resident tab + Government tab) works before the SQL is applied.
 *   3. Remote  rows of public.comments (docs/sql/007_comments.sql), live via Supabase realtime.
 *              Seeded rows carry the same demo_key as (1) and replace them.
 * DB_FEATURES.comments ("auto" | "mock" | "db") in src/lib/config.ts picks the mode.
 *
 * CONTRACT (other agents call these; keep the signatures):
 *   recordVerification — called by VerifyButtons after a "Still broken" / "It's fixed" (or hazard
 *   "Still icy" / "Cleared") vote, so it shows in the thread.
 *   recordJoin — called wherever a +1 ("I'm on this too") happens, so it shows as a compact event.
 *
 * City updates: an official reply posted with "Notify everyone on this report" (notifyAll, on by
 * default) becomes an in-app update for every device that reported, +1'd, voted on or commented on
 * that report (badge on its marker + "Update from the City" banner; targeting rules in
 * thread-rules.ts, the hook in components/fix311/thread/use-updates.ts). Seen updates are kept
 * in a per-device seen-set (localStorage), synced across tabs like the messages. No email or SMS.
 *
 * Privacy: messages carry a display name (first name + last initial) and never a device id or a
 * location. Photos are re-encoded through a canvas (≤ 800 px JPEG), which also drops EXIF/GPS.
 * Browser APIs are touched only on first subscription and inside actions; SSR gets the seeds.
 */
import { useSyncExternalStore } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { DB_FEATURES } from "./config";
import { PHOTOS, type DemoPhotoKey } from "./demo-content";
import { SEED_MESSAGES } from "./thread-seed";
import {
  ANONYMOUS_NEIGHBOR,
  MAX_PHOTOS,
  MAX_PHOTO_CHARS,
  isDisplayName,
  joinBody,
  validateCommentBody,
} from "./thread-rules";

export {
  MAX_COMMENT_CHARS,
  COUNTER_FROM,
  hasLink,
  validateCommentBody,
  formatDisplayName,
} from "./thread-rules";

export type VerificationEvent = {
  reportId: string;
  verdict: "fixed" | "still_broken";
  /** Photo as a URL or data URL, or null for "No photo". */
  photoUrl: string | null;
  /** The AI check, when it ran: same shape as VerificationResult["ai"] in src/lib/ai/client.ts. */
  ai?: { label: string; stillVisible: boolean; chip: string } | null | undefined;
  /** True when the photo was the demo photo ("Use demo photo"). */
  demoPhoto?: boolean | undefined;
};

export type JoinEvent = { reportId: string; neighborsNow: number };

export type ThreadKind = "comment" | "verification" | "official_reply" | "join";

export type ThreadMessage = {
  id: string;
  /** App report id: "m1"-style demo key for seeded reports, otherwise the report uuid. */
  reportId: string;
  kind: ThreadKind;
  /** First name + last initial, "A neighbor", or the City. */
  author: string;
  body: string;
  /** "demo:<DemoPhotoKey>" or a downscaled "data:image/jpeg;base64,…". */
  photos: string[];
  verdict: "fixed" | "still_broken" | null;
  /** What the AI photo check said ("pothole still visible"); shown with an AiChip. */
  aiLabel: string | null;
  official: boolean;
  /** Official replies: "Notify everyone on this report" (badge + banner for everyone on it). */
  notifyAll: boolean;
  flagged: boolean;
  createdAt: number;
  /** seed = thread-seed.ts; local = this browser only; db = public.comments. */
  source: "seed" | "local" | "db";
  demoKey: string | null;
  /** Posted from this browser (no "Report" option on your own messages). */
  mine: boolean;
};

// ---------------------------------------------------------------------------
// Seeds
// ---------------------------------------------------------------------------

const SEEDS: ThreadMessage[] = SEED_MESSAGES.map((s) => ({
  id: `seed-${s.demoKey}`,
  reportId: s.reportId,
  kind: s.kind,
  author: s.author,
  body: s.body,
  photos: s.photos.map((p) => `demo:${p}`),
  verdict: s.verdict ?? null,
  aiLabel: s.aiLabel ?? null,
  official: s.kind === "official_reply",
  notifyAll: s.kind === "official_reply",
  flagged: false,
  createdAt: Date.parse(s.at),
  source: "seed",
  demoKey: s.demoKey,
  mine: false,
}));

const EMPTY: ThreadMessage[] = [];
const SEEDS_BY_REPORT = new Map<string, ThreadMessage[]>();
for (const s of SEEDS) SEEDS_BY_REPORT.set(s.reportId, [...(SEEDS_BY_REPORT.get(s.reportId) ?? []), s]);

// ---------------------------------------------------------------------------
// Local (mock) store: localStorage + BroadcastChannel + storage events
// ---------------------------------------------------------------------------

const KEY = "fix311.comments.v1";
const NAME_KEY = "fix311.displayName.v1";
const SEEN_KEY = "fix311.cityUpdatesSeen.v1";
const CHANNEL = "fix311-comments";
const MAX_LOCAL = 80;

type Local = { messages: ThreadMessage[]; flagged: string[]; mine: string[] };
const EMPTY_LOCAL: Local = { messages: [], flagged: [], mine: [] };

let local: Local | null = null;
let bc: BroadcastChannel | null = null;

function readLocal(): Local {
  if (local) return local;
  try {
    const raw = window.localStorage.getItem(KEY);
    local = raw ? { ...EMPTY_LOCAL, ...(JSON.parse(raw) as Local) } : EMPTY_LOCAL;
  } catch {
    local = EMPTY_LOCAL;
  }
  return local;
}

function writeLocal(next: Local) {
  local = { messages: next.messages.slice(-MAX_LOCAL), flagged: next.flagged.slice(-300), mine: next.mine.slice(-300) };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(local));
  } catch {
    // Quota (photos are data URLs): keep the text, drop photos of the oldest half, try once more.
    const half = Math.floor(local.messages.length / 2);
    local = { ...local, messages: local.messages.map((m, i) => (i < half ? { ...m, photos: [] } : m)) };
    try {
      window.localStorage.setItem(KEY, JSON.stringify(local));
    } catch {
      // Still too big: the messages live in memory for this tab only.
    }
  }
  bc?.postMessage("changed");
  changed();
}

function addLocal(m: ThreadMessage) {
  const cur = readLocal();
  writeLocal({ ...cur, messages: [...cur.messages.filter((x) => x.id !== m.id), m], mine: [...cur.mine, m.id] });
}

function dropLocal(id: string) {
  const cur = readLocal();
  if (!cur.messages.some((m) => m.id === id)) return;
  writeLocal({ ...cur, messages: cur.messages.filter((m) => m.id !== id) });
}

// ---------------------------------------------------------------------------
// Remote (Supabase public.comments). Untyped until Lovable regenerates the types.
// ---------------------------------------------------------------------------

type Row = {
  id: string;
  report_id: string;
  kind: ThreadKind;
  author_display: string;
  body: string | null;
  photo_urls: string[] | null;
  verdict: "fixed" | "still_broken" | null;
  ai_label: string | null;
  is_official: boolean | null;
  /** 007: "Notify everyone on this report" (official replies; default true). */
  notify_all?: boolean | null;
  flagged: boolean | null;
  is_demo: boolean | null;
  demo_key: string | null;
  created_at: string;
};
type PgError = { code?: string; message: string } | null;
type Res<T> = PromiseLike<{ data: T | null; error: PgError }>;
type Filter<T> = Res<T> & {
  eq(c: string, v: unknown): Filter<T>;
  not(c: string, op: string, v: unknown): Filter<T>;
  order(c: string, o: { ascending: boolean }): Filter<T>;
  limit(n: number): Filter<T>;
  maybeSingle(): Res<T extends (infer U)[] ? U : T>;
};
type UntypedTable = {
  select<T>(cols: string): Filter<T>;
  insert(row: Record<string, unknown>): PromiseLike<{ error: PgError }>;
};
const table = (name: string) => (supabase as unknown as { from(t: string): UntypedTable }).from(name);
const rpc = (fn: string, args: Record<string, unknown>) =>
  (supabase as unknown as { rpc(f: string, a: Record<string, unknown>): PromiseLike<{ error: PgError }> }).rpc(fn, args);

let remoteRows: Row[] = [];
let remoteState: "idle" | "loading" | "live" | "off" = "idle";
let channel: RealtimeChannel | null = null;
/** Seeded reports live in the DB under a uuid; the app addresses them by demo_key (m1…). */
const keyToUuid = new Map<string, string>();
const uuidToKey = new Map<string, string>();

function upsertRow(row: Row) {
  remoteRows = [...remoteRows.filter((r) => r.id !== row.id), row];
  // The database copy wins: forget the local copy of the same message.
  if (local?.messages.some((m) => m.id === row.id)) dropLocal(row.id);
}

async function fetchRow(id: string) {
  const { data } = await table("comments").select<Row[]>("*").eq("id", id).maybeSingle();
  if (data) {
    upsertRow(data);
    changed();
  }
}

async function startRemote() {
  if (remoteState !== "idle") return;
  if (DB_FEATURES.comments === "mock") {
    remoteState = "off";
    return;
  }
  remoteState = "loading";
  try {
    const [comments, reports] = await Promise.all([
      table("comments").select<Row[]>("*").order("created_at", { ascending: true }).limit(2000),
      table("reports").select<{ id: string; demo_key: string }[]>("id,demo_key").not("demo_key", "is", null),
    ]);
    if (comments.error) throw comments.error;
    for (const r of reports.data ?? []) {
      keyToUuid.set(r.demo_key, r.id);
      uuidToKey.set(r.id, r.demo_key);
    }
    remoteRows = [];
    for (const row of comments.data ?? []) upsertRow(row);
    remoteState = "live";
    changed();
    channel = supabase
      .channel("fix311-comments")
      .on("postgres_changes", { event: "*", schema: "public", table: "comments" }, (payload) => {
        if (payload.eventType === "DELETE") {
          const old = payload.old as Partial<Row>;
          remoteRows = remoteRows.filter((r) => r.id !== old.id);
        } else {
          const row = payload.new as Row;
          // Realtime drops large values (photo data URLs) from oversized payloads: fetch the row.
          if (!Array.isArray(row.photo_urls) && row.id) {
            void fetchRow(row.id);
            return;
          }
          upsertRow(row);
        }
        changed();
      })
      .subscribe();
  } catch (e) {
    // 007_comments.sql not applied yet (PGRST205), env missing, or offline: mock mode.
    if (DB_FEATURES.comments === "db") console.warn("[comments-store] database unavailable:", e);
    remoteState = "off";
  }
}

function fromRow(r: Row, mine: Set<string>): ThreadMessage {
  return {
    id: r.id,
    reportId: uuidToKey.get(r.report_id) ?? r.report_id,
    kind: r.kind,
    author: r.author_display,
    body: r.body ?? "",
    photos: r.photo_urls ?? [],
    verdict: r.verdict,
    aiLabel: r.ai_label,
    official: !!r.is_official,
    notifyAll: !!r.is_official && r.notify_all !== false,
    flagged: !!r.flagged,
    createdAt: Date.parse(r.created_at) || Date.now(),
    source: "db",
    demoKey: r.demo_key,
    mine: mine.has(r.id),
  };
}

function reportUuid(reportId: string): string | null {
  return keyToUuid.get(reportId) ?? (/^[0-9a-f-]{36}$/i.test(reportId) ? reportId : null);
}

/** Insert a public (non-official) row. False when there is no live table or the insert failed. */
async function insertRemote(m: ThreadMessage): Promise<boolean> {
  if (remoteState !== "live") return false;
  const uuid = reportUuid(m.reportId);
  if (!uuid) return false;
  const { error } = await table("comments").insert({
    id: m.id,
    report_id: uuid,
    kind: m.kind,
    author_display: m.author,
    body: m.body,
    photo_urls: m.photos,
    verdict: m.verdict,
    ai_label: m.aiLabel,
    is_official: false,
    flagged: false,
    // Hackathon rule: every app-created row is demo data (one delete resets the shared DB).
    is_demo: true,
  });
  if (error) {
    console.warn("[comments-store] insert failed, kept on this device:", error.message);
    return false;
  }
  upsertRow({
    id: m.id,
    report_id: uuid,
    kind: m.kind,
    author_display: m.author,
    body: m.body,
    photo_urls: m.photos,
    verdict: m.verdict,
    ai_label: m.aiLabel,
    is_official: false,
    flagged: false,
    is_demo: true,
    demo_key: null,
    created_at: new Date(m.createdAt).toISOString(),
  });
  changed();
  return true;
}

// ---------------------------------------------------------------------------
// Merge
// ---------------------------------------------------------------------------

/** Pure merge (exported for tests): DB rows replace seeds with the same demo_key and local copies with the same id. */
export function mergeThread(seeds: ThreadMessage[], localMsgs: ThreadMessage[], remote: ThreadMessage[], flagged: string[] = []): ThreadMessage[] {
  const remoteIds = new Set(remote.map((m) => m.id));
  const remoteKeys = new Set(remote.map((m) => m.demoKey).filter(Boolean));
  const flaggedSet = new Set(flagged);
  return [
    ...seeds.filter((s) => !remoteKeys.has(s.demoKey)),
    ...localMsgs.filter((m) => !remoteIds.has(m.id)),
    ...remote,
  ]
    .map((m) => (flaggedSet.has(m.id) && !m.flagged && !m.official ? { ...m, flagged: true } : m))
    .sort((a, b) => a.createdAt - b.createdAt);
}

let version = 0;
const cache = new Map<string, { v: number; list: ThreadMessage[] }>();

function computeThread(reportId: string): ThreadMessage[] {
  const hit = cache.get(reportId);
  if (hit && hit.v === version) return hit.list;
  const l = readLocal();
  const mine = new Set(l.mine);
  const remote = remoteState === "live" ? remoteRows.map((r) => fromRow(r, mine)).filter((m) => m.reportId === reportId) : [];
  const list = mergeThread(
    SEEDS_BY_REPORT.get(reportId) ?? EMPTY,
    l.messages.filter((m) => m.reportId === reportId).map((m) => ({ ...m, mine: true })),
    remote,
    l.flagged,
  );
  const out = list.length ? list : EMPTY;
  cache.set(reportId, { v: version, list: out });
  return out;
}

let allCache: { v: number; list: ThreadMessage[] } | null = null;

/** Every message on every report (seeds, local, database), each thread merged as in useThread. */
function computeAll(): ThreadMessage[] {
  if (allCache && allCache.v === version) return allCache.list;
  const ids = new Set<string>(SEEDS_BY_REPORT.keys());
  for (const m of readLocal().messages) ids.add(m.reportId);
  if (remoteState === "live") for (const r of remoteRows) ids.add(uuidToKey.get(r.report_id) ?? r.report_id);
  const list = [...ids].flatMap((id) => computeThread(id));
  allCache = { v: version, list: list.length ? list : EMPTY };
  return allCache.list;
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
  try {
    bc = new BroadcastChannel(CHANNEL);
    bc.onmessage = () => {
      local = null;
      seen = null;
      changed();
    };
  } catch {
    bc = null;
  }
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) {
      local = null;
      changed();
    } else if (e.key === SEEN_KEY) {
      seen = null;
      changed();
    } else if (e.key === NAME_KEY) changed();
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

/** The conversation under one report, oldest first. SSR (and the first client render) get the seeds. */
export function useThread(reportId: string): ThreadMessage[] {
  return useSyncExternalStore(
    subscribe,
    () => computeThread(reportId),
    () => SEEDS_BY_REPORT.get(reportId) ?? EMPTY,
  );
}

/** Snapshot outside React. */
export function getThread(reportId: string): ThreadMessage[] {
  ensureStarted();
  return computeThread(reportId);
}

/** Every message on every report (for City updates). SSR gets the seeds. */
export function useAllMessages(): ThreadMessage[] {
  return useSyncExternalStore(subscribe, computeAll, () => SEEDS);
}

// ---------------------------------------------------------------------------
// City updates seen on this device (localStorage, synced across tabs)
// ---------------------------------------------------------------------------

const EMPTY_SEEN: ReadonlySet<string> = new Set();
let seen: ReadonlySet<string> | null = null;

function readSeen(): ReadonlySet<string> {
  if (seen) return seen;
  try {
    const raw = window.localStorage.getItem(SEEN_KEY);
    const ids = raw ? (JSON.parse(raw) as unknown) : [];
    seen = new Set(Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : []);
  } catch {
    seen = new Set();
  }
  return seen;
}

/** Ids of official replies this device has already seen (badge cleared). Empty during SSR. */
export function useSeenUpdates(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, readSeen, () => EMPTY_SEEN);
}

/** Mark City updates as seen (they stay in the thread; the badge and banner go). */
export function markUpdatesSeen(ids: string[]): void {
  if (typeof window === "undefined" || !ids.length) return;
  ensureStarted();
  const cur = readSeen();
  if (ids.every((id) => cur.has(id))) return;
  const next = [...cur, ...ids.filter((id) => !cur.has(id))].slice(-300);
  seen = new Set(next);
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(next));
  } catch {
    // Storage full: seen for this tab only.
  }
  bc?.postMessage("changed");
  changed();
}

/** True once public.comments is live (otherwise everything is local mock data, tagged Simulated). */
export function useThreadLive(): boolean {
  return useSyncExternalStore(subscribe, () => remoteState === "live", () => false);
}

// ---------------------------------------------------------------------------
// Display name (client only): first name + last initial, asked once, kept on this device
// ---------------------------------------------------------------------------

function readName(): string | null {
  try {
    const n = window.localStorage.getItem(NAME_KEY);
    return n && isDisplayName(n) ? n : null;
  } catch {
    return null;
  }
}

export function getDisplayName(): string | null {
  return typeof window === "undefined" ? null : readName();
}

export function setDisplayName(name: string) {
  if (!isDisplayName(name)) return;
  window.localStorage.setItem(NAME_KEY, name);
  changed();
}

/** "Maya R." or null (unknown, or during SSR). */
export function useDisplayName(): string | null {
  return useSyncExternalStore(subscribe, readName, () => null);
}

// ---------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------

const DEMO_BY_PATH = new Map(Object.entries(PHOTOS).map(([k, p]) => [p.src.split("?")[0]!, k as DemoPhotoKey]));

/** demo: and small JPEG data URLs pass; anything else is dropped (no external links in the thread). */
function acceptablePhoto(p: string): boolean {
  if (p.startsWith("demo:")) return p.slice(5) in PHOTOS;
  return p.startsWith("data:image/jpeg;base64,") && p.length <= MAX_PHOTO_CHARS;
}

/** Normalize a photo from another component (URL, blob URL or data URL) into what the thread stores. */
async function normalizePhoto(url: string): Promise<string | null> {
  try {
    const path = url.startsWith("/") ? url.split("?")[0]! : (() => {
      try {
        const u = new URL(url);
        return u.origin === window.location.origin ? u.pathname : null;
      } catch {
        return null;
      }
    })();
    const demo = path ? DEMO_BY_PATH.get(path) : undefined;
    if (demo) return `demo:${demo}`;
    if (acceptablePhoto(url)) return url;
    const { downscaleToDataUrl } = await import("@/components/fix311/thread/photo");
    const blob = await (await fetch(url)).blob();
    return await downscaleToDataUrl(blob);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Writes (call from event handlers)
// ---------------------------------------------------------------------------

export type PostResult = { ok: true; saved: boolean } | { ok: false; error: string };

function newMessage(p: Partial<ThreadMessage> & Pick<ThreadMessage, "reportId" | "kind" | "author">): ThreadMessage {
  return {
    id: crypto.randomUUID(),
    body: "",
    photos: [],
    verdict: null,
    aiLabel: null,
    official: false,
    notifyAll: false,
    flagged: false,
    createdAt: Date.now(),
    source: "local",
    demoKey: null,
    mine: true,
    ...p,
  };
}

/** Show it now (this tab and the other tabs), then save it to the database when the table is live. */
async function publish(m: ThreadMessage): Promise<boolean> {
  ensureStarted();
  addLocal(m);
  return insertRemote(m);
}

/** A neighbor comment. The device must have a display name (the composer asks for it first). */
export async function postComment(input: { reportId: string; body: string; photos?: string[] | undefined }): Promise<PostResult> {
  const author = readName();
  if (!author) return { ok: false, error: "Add your first name and last initial first." };
  const photos = (input.photos ?? []).filter(acceptablePhoto).slice(0, MAX_PHOTOS);
  const err = validateCommentBody(input.body, { allowEmpty: photos.length > 0 });
  if (err) return { ok: false, error: err };
  const saved = await publish(newMessage({ reportId: input.reportId, kind: "comment", author, body: input.body.trim(), photos }));
  return { ok: true, saved };
}

const AI_TIMEOUT_MS = 8000;

/**
 * An official reply from the Government Console. Saved by a server function with the service role
 * (the public can't insert official rows). Without the table or the service key, the reply stays
 * in this browser (and its other tabs), tagged Simulated like every official reply in the demo.
 */
export async function postOfficialReply(input: {
  reportId: string;
  body: string;
  /** "Notify everyone on this report" (default on): in-app update for everyone on it. */
  notifyAll?: boolean | undefined;
}): Promise<PostResult> {
  ensureStarted();
  const err = validateCommentBody(input.body);
  if (err) return { ok: false, error: err };
  const body = input.body.trim();
  const notifyAll = input.notifyAll !== false;
  if (remoteState === "live") {
    try {
      const { postOfficialReply: serverPost } = await import("@/server-fns/comments.functions");
      const res = await Promise.race([
        serverPost({ data: { report_id: input.reportId, body, notify_all: notifyAll } }),
        new Promise<null>((r) => setTimeout(() => r(null), AI_TIMEOUT_MS)),
      ]);
      if (res && res.ok && res.row) {
        const l = readLocal();
        writeLocal({ ...l, mine: [...l.mine, res.row.id] });
        upsertRow(res.row as Row);
        changed();
        return { ok: true, saved: true };
      }
    } catch {
      // Fall through to the local copy.
    }
  }
  addLocal(newMessage({ reportId: input.reportId, kind: "official_reply", author: "City of Chicago", body, official: true, notifyAll }));
  return { ok: true, saved: false };
}

/** Flag a neighbor's message for the City to review. Never un-flags. */
export async function flagComment(id: string): Promise<void> {
  ensureStarted();
  const l = readLocal();
  writeLocal({ ...l, flagged: [...l.flagged.filter((x) => x !== id), id] });
  if (remoteState === "live" && remoteRows.some((r) => r.id === id)) {
    const { error } = await rpc("flag_comment", { comment_id: id });
    if (error) console.warn("[comments-store] flag failed, kept on this device:", error.message);
  }
}

/** A "Still broken" / "It's fixed" vote, shown in the thread with its photo (or "No photo") and AI check. */
export function recordVerification(e: VerificationEvent): void {
  if (typeof window === "undefined") return;
  void (async () => {
    const photo = e.photoUrl ? await normalizePhoto(e.photoUrl) : null;
    await publish(
      newMessage({
        reportId: e.reportId,
        kind: "verification",
        author: readName() ?? ANONYMOUS_NEIGHBOR,
        verdict: e.verdict,
        photos: photo ? [photo] : [],
        aiLabel: e.ai?.label ? e.ai.label.replace(/\.$/, "").slice(0, 80) : null,
      }),
    );
  })();
}

/** "Priya N. joined, 9 neighbors now". */
export function recordJoin(e: JoinEvent): void {
  if (typeof window === "undefined") return;
  void publish(newMessage({ reportId: e.reportId, kind: "join", author: readName() ?? ANONYMOUS_NEIGHBOR, body: joinBody(e.neighborsNow) }));
}

/** For tests: reset module state. */
export function __resetForTests() {
  local = null;
  seen = null;
  allCache = null;
  remoteRows = [];
  remoteState = "idle";
  started = false;
  cache.clear();
  try {
    bc?.close();
  } catch {
    // ignore
  }
  bc = null;
  channel = null;
  changed();
}
