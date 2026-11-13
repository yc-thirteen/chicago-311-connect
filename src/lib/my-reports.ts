/**
 * Reports made on this device, kept in localStorage until the Supabase tables exist (SPEC §9).
 * Browser-only: read through useMyReports(), which returns [] during SSR.
 *
 * Cross-tab: every write is broadcast (BroadcastChannel + the storage event), so /resident and
 * /city open in two tabs of one browser stay in sync for the demo. src/lib/reports-store.ts
 * builds the shared map's report list on top of this.
 */
import { useSyncExternalStore } from "react";
import type { Category } from "./demo-content";

export type MyReport = {
  id: string;
  category: Category;
  title: string;
  address: string;
  lat: number;
  lng: number;
  srNumber: string;
  /** "new" = sent to 311; "plus_one" = joined an existing report. */
  kind: "new" | "plus_one";
  /** For a +1: the report it joined. */
  parentId?: string;
  neighbors: number;
  createdAt: number;
  hazard?: boolean;
};

export const MY_REPORTS_KEY = "fix311.myReports.v1";
const KEY = MY_REPORTS_KEY;
const CHANNEL = "fix311-reports";
const EMPTY: MyReport[] = [];
let cache: MyReport[] | null = null;
const listeners = new Set<() => void>();

function read(): MyReport[] {
  if (cache) return cache;
  try {
    cache = JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as MyReport[];
  } catch {
    cache = [];
  }
  return cache;
}

/** Ids written by this tab, so a broadcast echo isn't mistaken for a report from elsewhere. */
const ownIds = new Set<string>();
/** Called with each report that arrived from another tab (for the one-shot drop-in pulse). */
const remoteArrivals = new Set<(r: MyReport) => void>();

let channel: BroadcastChannel | null = null;
let wired = false;

function notify() {
  listeners.forEach((l) => l());
}

/** Wire cross-tab sync once, on first subscription (browser only). */
function wire() {
  if (wired || typeof window === "undefined") return;
  wired = true;
  const reload = () => {
    const before = new Set((cache ?? []).map((r) => r.id));
    cache = null;
    const after = read();
    after.filter((r) => !before.has(r.id) && !ownIds.has(r.id)).forEach((r) => remoteArrivals.forEach((f) => f(r)));
    notify();
  };
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) reload();
  });
  if ("BroadcastChannel" in window) {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = () => reload();
  }
}

export function addMyReport(r: MyReport) {
  ownIds.add(r.id);
  cache = [r, ...read()].slice(0, 20);
  window.localStorage.setItem(KEY, JSON.stringify(cache));
  wire();
  channel?.postMessage({ type: "report", id: r.id });
  notify();
}

export function subscribeMyReports(l: () => void) {
  wire();
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function getMyReportsSnapshot(): MyReport[] {
  wire();
  return read();
}

export function getMyReportsServerSnapshot(): MyReport[] {
  return EMPTY;
}

/** Subscribe to reports that arrived from another tab. Returns an unsubscribe function. */
export function onRemoteMyReport(f: (r: MyReport) => void) {
  wire();
  remoteArrivals.add(f);
  return () => {
    remoteArrivals.delete(f);
  };
}

export function useMyReports(): MyReport[] {
  return useSyncExternalStore(subscribeMyReports, getMyReportsSnapshot, getMyReportsServerSnapshot);
}

/** Simulated SR number, format SR26-XXXXXXXX (SPEC §4.3). Call from event handlers only. */
export function simulatedSrNumber() {
  return `SR26-${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
}
