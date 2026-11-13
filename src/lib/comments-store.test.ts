import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DB_FEATURES } from "./config";
import {
  __resetForTests,
  getThread,
  mergeThread,
  postComment,
  recordJoin,
  setDisplayName,
  type ThreadMessage,
} from "./comments-store";
import { formatDisplayName, formatThreadTime, hasLink, validateCommentBody, MAX_COMMENT_CHARS } from "./thread-rules";

describe("comment validation", () => {
  it("accepts plain text up to 500 characters", () => {
    expect(validateCommentBody("Worse after the rain.")).toBeNull();
    expect(validateCommentBody("a".repeat(MAX_COMMENT_CHARS))).toBeNull();
  });

  it("rejects empty text and text over 500 characters", () => {
    expect(validateCommentBody("   ")).toMatch(/Write a message/);
    expect(validateCommentBody("   ", { allowEmpty: true })).toBeNull();
    expect(validateCommentBody("a".repeat(MAX_COMMENT_CHARS + 3))).toMatch(/500 characters. Remove 3/);
  });

  it("rejects links: scheme, www. and bare domains", () => {
    for (const t of [
      "see https://example.org/x",
      "http://foo",
      "go to www.pothole-deals",
      "check example.com for more",
      "Maps.Google.COM has it",
      "visit cheap-tires.shop",
    ]) {
      expect(hasLink(t), t).toBe(true);
      expect(validateCommentBody(t)).toMatch(/Links aren't allowed/);
    }
  });

  it("does not mistake ordinary sentences for links", () => {
    for (const t of ["It's 4 in. deep, e.g. a bike wheel fits.", "S Woodlawn Ave. at 58th St.", "Fixed?No. Still there.", "Cost was 3.50 per bag"]) {
      expect(hasLink(t), t).toBe(false);
    }
  });
});

describe("display name", () => {
  it("formats first name + last initial", () => {
    expect(formatDisplayName("maya", "r")).toBe("Maya R.");
    expect(formatDisplayName("  Ana  ", "t.")).toBe("Ana T.");
    expect(formatDisplayName("José", "ñ")).toBe("José Ñ.");
  });
  it("rejects anything else", () => {
    expect(formatDisplayName("", "R")).toBeNull();
    expect(formatDisplayName("Maya", "")).toBeNull();
    expect(formatDisplayName("Maya", "Ro")).toBeNull();
    expect(formatDisplayName("http://x", "R")).toBeNull();
  });
});

describe("thread time", () => {
  it("uses Chicago time and en-US", () => {
    const at = Date.parse("2026-10-20T07:42:00-05:00");
    expect(formatThreadTime(at, Date.parse("2026-11-13T12:00:00-06:00"))).toBe("Tue, Oct 20, 7:42 am");
    expect(formatThreadTime(at, Date.parse("2026-11-13T12:00:00-06:00"), false)).toBe("Tue, Oct 20");
    expect(formatThreadTime(at, at + 30_000)).toBe("Just now");
    expect(formatThreadTime(at, at + 12 * 60_000)).toBe("12 min ago");
    expect(formatThreadTime(at, at + 3 * 3_600_000)).toBe("Today, 7:42 am");
  });
});

const msg = (p: Partial<ThreadMessage>): ThreadMessage => ({
  id: "x",
  reportId: "m1",
  kind: "comment",
  author: "Dev P.",
  body: "hi",
  photos: [],
  verdict: null,
  aiLabel: null,
  official: false,
  flagged: false,
  createdAt: 0,
  source: "seed",
  demoKey: null,
  mine: false,
  ...p,
});

describe("mergeThread", () => {
  it("lets database rows replace seeds (demo_key) and local copies (id), oldest first", () => {
    const seeds = [msg({ id: "seed-a", demoKey: "m1-c1", createdAt: 1 }), msg({ id: "seed-b", demoKey: "m1-c2", createdAt: 2 })];
    const local = [msg({ id: "L1", source: "local", createdAt: 5 }), msg({ id: "L2", source: "local", createdAt: 4 })];
    const remote = [msg({ id: "uuid-a", demoKey: "m1-c1", source: "db", createdAt: 1 }), msg({ id: "L1", source: "db", createdAt: 5 })];
    const out = mergeThread(seeds, local, remote, ["seed-b"]);
    expect(out.map((m) => `${m.id}:${m.source}`)).toEqual(["uuid-a:db", "seed-b:seed", "L2:local", "L1:db"]);
    expect(out.find((m) => m.id === "seed-b")!.flagged).toBe(true);
  });
});

/** In-memory Storage (Node's experimental global localStorage shadows jsdom's here). */
function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

describe("mock mode (no comments table): local store and cross-tab sync", () => {
  const saved = DB_FEATURES.comments;
  beforeEach(() => {
    Object.defineProperty(window, "localStorage", { configurable: true, value: memoryStorage() });
    DB_FEATURES.comments = "mock";
    window.localStorage.clear();
    __resetForTests();
  });
  afterEach(() => {
    DB_FEATURES.comments = saved;
  });

  it("serves the hero seed thread", () => {
    const t = getThread("m1");
    expect(t.length).toBeGreaterThanOrEqual(6);
    expect(t.filter((m) => m.kind === "official_reply").length).toBe(2);
    expect(t.every((m, i) => i === 0 || t[i - 1]!.createdAt <= m.createdAt)).toBe(true);
  });

  it("needs a display name, validates, then posts and persists", async () => {
    expect(await postComment({ reportId: "m3", body: "Deep one." })).toMatchObject({ ok: false });
    setDisplayName("Maya R.");
    expect(await postComment({ reportId: "m3", body: "see www.x" })).toMatchObject({ ok: false });
    expect(await postComment({ reportId: "m3", body: "a".repeat(501) })).toMatchObject({ ok: false });
    expect(await postComment({ reportId: "m3", body: "  Deep one.  " })).toEqual({ ok: true, saved: false });
    const t = getThread("m3");
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ author: "Maya R.", body: "Deep one.", source: "local", mine: true });
    expect(window.localStorage.getItem("fix311.comments.v1")).toContain("Deep one.");
  });

  it("picks up a message written by another tab (storage event)", () => {
    expect(getThread("m2")).toHaveLength(0);
    const other = {
      messages: [msg({ id: "other-tab", reportId: "m2", source: "local", createdAt: Date.now(), body: "From the other tab" })],
      flagged: [],
      mine: [],
    };
    window.localStorage.setItem("fix311.comments.v1", JSON.stringify(other));
    window.dispatchEvent(new StorageEvent("storage", { key: "fix311.comments.v1" }));
    expect(getThread("m2").map((m) => m.body)).toEqual(["From the other tab"]);
  });

  it("records a +1 as a compact join event", () => {
    recordJoin({ reportId: "m4", neighborsNow: 9 });
    const j = getThread("m4")[0]!;
    expect(j).toMatchObject({ kind: "join", author: "A neighbor", body: "9 neighbors now" });
  });
});
