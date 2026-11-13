/**
 * The City's urgency weights ("Priority weights", tagged "Your settings"). Persisted on
 * this device; the SQL view reads the priority_weights table (docs/sql/011_urgency.sql).
 * Changing them re-sorts the list live: pure math, no AI calls.
 */
import { useSyncExternalStore } from "react";
import { DEFAULT_WEIGHTS, type Weights } from "./priority";

const KEY = "fix311.priorityWeights.v2";
let cache: Weights | null = null;
const listeners = new Set<() => void>();

function read(): Weights {
  if (cache) return cache;
  try {
    cache = { ...DEFAULT_WEIGHTS, ...(JSON.parse(window.localStorage.getItem(KEY) ?? "null") ?? {}) } as Weights;
  } catch {
    cache = DEFAULT_WEIGHTS;
  }
  return cache;
}

export function setPriorityWeights(w: Weights) {
  cache = w;
  window.localStorage.setItem(KEY, JSON.stringify(w));
  listeners.forEach((l) => l());
}

export function usePriorityWeights(): Weights {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    read,
    () => DEFAULT_WEIGHTS,
  );
}
