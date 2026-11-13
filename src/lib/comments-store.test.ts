import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DB_FEATURES } from "./config";
import {
  __resetForTests,
  getThread,
  markUpdatesSeen,
  mergeThread,
  postComment,
  postOfficialReply,
  recordJoin,
  setDisplayName,
  type ThreadMessage,
} from "./comments-store";
import {
  engagementByReport,
  formatDisplayName,
  formatThreadTime,
  hasLink,
  unseenUpdates,
  validateCommentBody,
  MAX_COMMENT_CHARS,
  UPDATE_CLOCK_SLACK_MS,
} from "./thread-rules";
import { deviceActivity } from "@/components/fix311/thread/use-updates";
import type { Report } from "./reports-store";
import type { MyReport } from "./my-reports";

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
  notifyAll: false,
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

describe("notify everyone: who gets the City update", () => {
  const T = Date.parse("2026-11-13T10:00:00-06:00");
  const reply = (p: Partial<ThreadMessage>) => msg({ kind: "official_reply", official: true, notifyAll: true, author: "City of Chicago", ...p });

  it("targets devices that reported, +1'd, voted or commented, from when they got involved", () => {
    const report = (p: Partial<Report>) => ({ id: "r", mine: false, joined: false, createdAt: 0, ...p }) as Report;
    const device: MyReport[] = [
      { id: "new-1", kind: "new", createdAt: T, category: "pothole", title: "", address: "", lat: 0, lng: 0, srNumber: "", neighbors: 0 },
      { id: "p1", kind: "plus_one", parentId: "m1", createdAt: T + 10, category: "pothole", title: "", address: "", lat: 0, lng: 0, srNumber: "", neighbors: 9 },
    ];
    const reports = [
      report({ id: "new-1", mine: true, createdAt: T }),
      report({ id: "m1", joined: true }),
      report({ id: "m5", joined: true, myVerification: { reportId: "m5", verdict: "still_broken", photo: "none", stored: false, at: T + 20 } }),
      report({ id: "m9" }),
    ];
    const messages = [
      msg({ id: "c1", reportId: "m3", mine: true, createdAt: T + 30 }), // a comment from this device
      reply({ id: "own-reply", reportId: "m9", mine: true, createdAt: T + 40 }), // the City's own reply (console tab) is no engagement
    ];
    const engaged = engagementByReport(deviceActivity(reports, device, messages));
    expect([...engaged.keys()].sort()).toEqual(["m1", "m3", "m5", "new-1"]);
    expect(engaged.get("m1")).toBe(T + 10);
  });

  it("only official replies with Notify everyone on, after joining, not yet seen", () => {
    const engaged = new Map([
      ["m1", T],
      ["m3", T],
    ]);
    const messages = [
      reply({ id: "a", reportId: "m1", createdAt: T + 60_000 }), // yes
      reply({ id: "b", reportId: "m1", createdAt: T + 120_000, notifyAll: false }), // checkbox off
      reply({ id: "c", reportId: "m1", createdAt: T - UPDATE_CLOCK_SLACK_MS - 1 }), // before this device joined (seeded history)
      reply({ id: "d", reportId: "m2", createdAt: T + 60_000 }), // a report this device isn't on
      msg({ id: "e", reportId: "m1", createdAt: T + 60_000 }), // a neighbor comment, not the City
      reply({ id: "f", reportId: "m3", createdAt: T + 30_000 }), // seen already
      { ...reply({ id: "g", reportId: "m3", createdAt: T + 90_000 }), notifyAll: undefined as unknown as boolean }, // older local copies: on by default
    ];
    const out = unseenUpdates(messages, engaged, new Set(["f"]));
    expect([...out.entries()].map(([k, v]) => [k, v.map((m) => m.id)])).toEqual([
      ["m1", ["a"]],
      ["m3", ["g"]],
    ]);
  });
});

describe("official reply in mock mode", () => {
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

  it("stores Notify everyone on the message (default on) and keeps a seen-set", async () => {
    expect(await postOfficialReply({ reportId: "m3", body: "Crew on Monday." })).toEqual({ ok: true, saved: false });
    expect(await postOfficialReply({ reportId: "m3", body: "FYI only.", notifyAll: false })).toEqual({ ok: true, saved: false });
    const replies = getThread("m3").filter((m) => m.kind === "official_reply");
    expect(replies.map((m) => [m.body, m.notifyAll, m.author])).toEqual([
      ["Crew on Monday.", true, "City of Chicago"],
      ["FYI only.", false, "City of Chicago"],
    ]);
    markUpdatesSeen([replies[0]!.id]);
    expect(JSON.parse(window.localStorage.getItem("fix311.cityUpdatesSeen.v1")!)).toEqual([replies[0]!.id]);
  });
});
