/**
 * The City's priority weights ("Priority weights", tagged "Your settings"). Persisted on
 * this device until the priority_weights table (docs/sql/002_priority.sql) is applied.
 * Changing them re-sorts the list live: pure math, no AI calls.
 */
import { useSyncExternalStore } from "react";
import { DEFAULT_WEIGHTS, type Weights } from "./priority";

const KEY = "fix311.priorityWeights.v1";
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
