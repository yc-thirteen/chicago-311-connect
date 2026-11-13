/**
 * Pure rules for the report conversation thread, shared by the browser store, the official-reply
 * server function and the tests. The same limits are enforced again in the database
 * (docs/sql/007_comments.sql CHECK constraints), so the browser check is only for a clear message.
 */

export const MAX_COMMENT_CHARS = 500;
/** Show the live counter from here on. */
export const COUNTER_FROM = 400;
export const MAX_PHOTOS = 2;
/** Downscaled JPEG data URL budget per photo (≤ 800 px edge). The DB CHECK allows 300k chars. */
export const MAX_PHOTO_CHARS = 240_000;
export const PHOTO_MAX_EDGE = 800;

const SCHEME_OR_WWW = /(https?:\/\/|www\.)/i;
/** Common TLDs only, so "Ave.It" typos are not mistaken for links. Mirrored in 007_comments.sql. */
export const LINK_TLDS = [
  "com", "net", "org", "info", "biz", "io", "co", "us", "me", "ly", "app", "dev", "xyz", "site",
  "online", "link", "club", "top", "shop", "gov", "edu", "tv", "gg", "ai", "ru", "cn", "uk", "ca", "de",
] as const;
const BARE_DOMAIN = new RegExp(`\\b[a-z0-9][a-z0-9-]*(\\.[a-z0-9-]+)*\\.(${LINK_TLDS.join("|")})\\b`, "i");

export function hasLink(text: string): boolean {
  return SCHEME_OR_WWW.test(text) || BARE_DOMAIN.test(text);
}

/** Null when the text can be posted, otherwise the inline message to show. */
export function validateCommentBody(raw: string, opts: { allowEmpty?: boolean } = {}): string | null {
  const body = raw.trim();
  if (!body && !opts.allowEmpty) return "Write a message first.";
  if (body.length > MAX_COMMENT_CHARS) {
    const over = body.length - MAX_COMMENT_CHARS;
    return `Keep it to ${MAX_COMMENT_CHARS} characters. Remove ${over.toLocaleString("en-US")}.`;
  }
  if (hasLink(body)) return "Links aren't allowed. Describe what you see instead.";
  return null;
}

/** First name + last initial ("Maya R."). Null when invalid. */
export function formatDisplayName(first: string, lastInitial: string): string | null {
  const f = first.trim().replace(/\s+/g, " ");
  const l = lastInitial.trim().replace(/\.$/, "");
  if (!/^\p{L}[\p{L}' -]{0,29}$/u.test(f)) return null;
  if (!/^\p{L}$/u.test(l)) return null;
  return `${f.charAt(0).toLocaleUpperCase("en-US")}${f.slice(1)} ${l.toLocaleUpperCase("en-US")}.`;
}

/** Same shape the database accepts for author_display on public inserts. */
export function isDisplayName(name: string): boolean {
  return /^\p{L}[\p{L}' -]{0,29} \p{L}\.$/u.test(name);
}

/** Shown when the device has no display name (verifications and +1s don't stop to ask). */
export const ANONYMOUS_NEIGHBOR = "A neighbor";

export function firstName(display: string): string {
  return display.split(" ")[0] ?? display;
}

const DAY = 86_400_000;
const TZ = "America/Chicago";
const dayFmt = new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "numeric", day: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
const fullFmt = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric" });

const lowerAmPm = (s: string) => s.replace(/\s?(AM|PM)$/, (_, p: string) => ` ${p.toLowerCase()}`);

/**
 * Message time in Chicago time, en-US: "Just now", "12 min ago", "Today, 2:14 pm",
 * "Tue, Oct 20, 7:42 am". A fixed time zone keeps the server and browser renders identical.
 */
export function formatThreadTime(at: number, now = Date.now(), withTime = true): string {
  const diff = now - at;
  if (diff >= 0 && diff < 60_000) return "Just now";
  if (diff >= 0 && diff < 3_600_000) return `${Math.round(diff / 60_000).toLocaleString("en-US")} min ago`;
  const t = lowerAmPm(timeFmt.format(at));
  if (diff >= 0 && diff < DAY && dayFmt.format(at) === dayFmt.format(now)) return `Today, ${t}`;
  return withTime ? `${fullFmt.format(at)}, ${t}` : fullFmt.format(at);
}

/** "8 neighbors now" → 8 (join rows keep the count in the body). */
export function neighborsFromJoinBody(body: string): number | null {
  const m = /(\d[\d,]*)/.exec(body);
  return m ? Number(m[1]!.replace(/,/g, "")) : null;
}

export function joinBody(n: number): string {
  const c = Math.max(1, Math.round(n));
  return `${c.toLocaleString("en-US")} ${c === 1 ? "neighbor" : "neighbors"} now`;
}

// ---------------------------------------------------------------------------
// "Notify everyone on this report": who gets an official reply as an in-app update
// ---------------------------------------------------------------------------

/** Something this device did on a report: reported it, added a +1, voted, or posted in its thread. */
export type DeviceActivity = { reportId: string; at: number };

/**
 * Updates count from the first time this device got involved, minus this slack (device clocks vs
 * database time), so replies older than your +1 don't show up as news.
 */
export const UPDATE_CLOCK_SLACK_MS = 5 * 60_000;

/** reportId → when this device first got involved with it. */
export function engagementByReport(acts: Iterable<DeviceActivity>): Map<string, number> {
  const out = new Map<string, number>();
  for (const a of acts) {
    const at = Number.isFinite(a.at) ? a.at : 0;
    const cur = out.get(a.reportId);
    if (cur === undefined || at < cur) out.set(a.reportId, at);
  }
  return out;
}

export type UpdateCandidate = {
  id: string;
  reportId: string;
  kind: string;
  /** Official replies only: "Notify everyone on this report" (missing = on, the default). */
  notifyAll?: boolean | undefined;
  createdAt: number;
};

/**
 * Unseen City updates per report, oldest first: official replies posted with "Notify everyone"
 * on a report this device reported, +1'd, voted on or commented on, after it got involved, and
 * not marked seen yet. In-app only (no email, no SMS).
 */
export function unseenUpdates<T extends UpdateCandidate>(
  messages: Iterable<T>,
  engaged: ReadonlyMap<string, number>,
  seen: ReadonlySet<string>,
): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const m of messages) {
    if (m.kind !== "official_reply" || m.notifyAll === false || seen.has(m.id)) continue;
    const since = engaged.get(m.reportId);
    if (since === undefined || m.createdAt < since - UPDATE_CLOCK_SLACK_MS) continue;
    out.set(m.reportId, [...(out.get(m.reportId) ?? []), m]);
  }
  for (const list of out.values()) list.sort((a, b) => a.createdAt - b.createdAt);
  return out;
}
