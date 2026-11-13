/**
 * Simulated staff session for the Government Console (SPEC §3). No real auth: a flag in localStorage.
 * Browser-only: read through useCitySession(), which returns "unknown" during SSR and before
 * hydration, so layouts can wait instead of flashing the console or the redirect.
 */
import { useSyncExternalStore } from "react";

export const DEMO_ACCOUNT = {
  name: "City of Chicago · Department staff",
  email: "staff@demo.fix311",
} as const;

const KEY = "fix311.citySession.v1";
const listeners = new Set<() => void>();

export type SessionState = "unknown" | "signed-in" | "signed-out";

function read(): SessionState {
  try {
    return window.localStorage.getItem(KEY) ? "signed-in" : "signed-out";
  } catch {
    return "signed-out";
  }
}

function notify() {
  listeners.forEach((l) => l());
}

export function signIn() {
  window.localStorage.setItem(KEY, JSON.stringify({ account: DEMO_ACCOUNT.email, at: Date.now() }));
  notify();
}

export function signOut() {
  window.localStorage.removeItem(KEY);
  notify();
}

export function useCitySession(): SessionState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      const onStorage = (e: StorageEvent) => e.key === KEY && l();
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(l);
        window.removeEventListener("storage", onStorage);
      };
    },
    read,
    () => "unknown",
  );
}
