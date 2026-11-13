/**
 * Origins a server function can fetch the app's own photos from: the incoming request's origin,
 * then the published site (the Lovable preview needs a login, so it can refuse a server fetch).
 * Server-only: imported lazily inside handlers.
 */
import { getRequest } from "@tanstack/react-start/server";
import { PUBLISHED_URL } from "@/lib/config";

export function requestOrigins(): string[] {
  const out: string[] = [];
  try {
    out.push(new URL(getRequest().url).origin);
  } catch {
    // no request context (tests)
  }
  out.push(PUBLISHED_URL);
  return [...new Set(out)];
}
