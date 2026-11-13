/**
 * Reports made on this device, kept in localStorage until the Supabase tables exist (SPEC §9).
 * Browser-only: read through useMyReports(), which returns [] during SSR.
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

const KEY = "fix311.myReports.v1";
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

export function addMyReport(r: MyReport) {
  cache = [r, ...read()].slice(0, 20);
  window.localStorage.setItem(KEY, JSON.stringify(cache));
  listeners.forEach((l) => l());
}

export function useMyReports(): MyReport[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => EMPTY,
  );
}

/** Simulated SR number, format SR26-XXXXXXXX (SPEC §4.3). Call from event handlers only. */
export function simulatedSrNumber() {
  return `SR26-${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
}
