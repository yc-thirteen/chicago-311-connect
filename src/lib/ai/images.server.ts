/**
 * Fetch report photos server-side and turn them into base64 image blocks for the model.
 * Relative paths (/demo/…) are tried against each origin in order: the request's own origin, then
 * the published site (the Lovable preview needs a login, so its origin can return 401 to a server
 * fetch). Anything that isn't a small image is skipped; the AI call goes ahead with fewer photos.
 */
import type { ImageBlock } from "./anthropic.server";

const MAX_BYTES = 1_500_000;
const OK_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);

function toBase64(buf: ArrayBuffer): string {
  const g = globalThis as { Buffer?: { from(b: ArrayBuffer): { toString(enc: string): string } } };
  if (g.Buffer) return g.Buffer.from(buf).toString("base64");
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function candidates(src: string, origins: string[]): string[] {
  if (/^https?:\/\//i.test(src)) return [src];
  const path = src.startsWith("/") ? src : `/${src}`;
  return origins.filter(Boolean).map((o) => `${o.replace(/\/$/, "")}${path}`);
}

export async function imageBlockFromUrl(src: string, origins: string[], timeoutMs = 4_000): Promise<ImageBlock | null> {
  for (const url of candidates(src, origins)) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
      if (!res.ok || !OK_TYPES.has(type)) continue;
      const buf = await res.arrayBuffer();
      if (buf.byteLength === 0 || buf.byteLength > MAX_BYTES) continue;
      return { type: "image", source: { type: "base64", media_type: type, data: toBase64(buf) } };
    } catch {
      // try the next origin
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

/** Up to `max` photos, fetched in parallel, in the given order; failures are dropped. */
export async function imageBlocks(srcs: string[], origins: string[], max = 6): Promise<ImageBlock[]> {
  const unique = [...new Set(srcs)].slice(0, max);
  const blocks = await Promise.all(unique.map((s) => imageBlockFromUrl(s, origins)));
  return blocks.filter((b): b is ImageBlock => b !== null);
}
