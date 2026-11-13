import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/ai/log.server", () => ({ logAiCall: async () => {} }));
import {
  fallbackClassify,
  findDuplicate,
  matchExpressway,
  numberWord,
  shortStreet,
  spokenLine,
  tokensMatch,
  urgencyToSeverity,
} from "./rules";
import { handleVoiceReport, startOfChicagoDay, type VoiceDeps } from "./handler.server";
import { VoiceInputSchema } from "./input";
import { reverseGeocode } from "./geocode.server";
import { classifyVoice, URGENCY_CRITERIA } from "./classify.server";

// Jev goes through the gateway SDK: mock it so no test can reach the network.
const jev = vi.hoisted(() => ({ querySystemOne: vi.fn() }));
vi.mock("@lovable.dev/ai-gateway", () => jev);

// Never make real network calls: blank the gateway key and block fetch unless a test mocks it.
beforeEach(() => {
  vi.stubEnv("LOVABLE_API_KEY", "");
  vi.stubGlobal("fetch", vi.fn(async () => {
    throw new Error("Unmocked fetch in test");
  }));
  jev.querySystemOne.mockReset();
  jev.querySystemOne.mockRejectedValue(new Error("Unmocked Jev call in test"));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("shortcut token", () => {
  it("matches only the exact secret", async () => {
    expect(await tokensMatch("s3cret-token", "s3cret-token")).toBe(true);
    expect(await tokensMatch("s3cret-tokeN", "s3cret-token")).toBe(false);
    expect(await tokensMatch("", "s3cret-token")).toBe(false);
    expect(await tokensMatch(null, "s3cret-token")).toBe(false);
  });

  it("endpoint: 500 without SHORTCUT_TOKEN, 401 on a wrong token, 400 on bad JSON", async () => {
    const { Route } = await import("@/routes/api/voice-report");
    const post = (Route.options as unknown as { server: { handlers: { POST: (c: { request: Request }) => Promise<Response> } } }).server.handlers.POST;
    const req = (token?: string, body = '{"text":"pothole","lat":41.79,"lng":-87.59}') =>
      new Request("http://x/api/voice-report", { method: "POST", headers: { "content-type": "application/json", ...(token ? { "x-shortcut-token": token } : {}) }, body });
    vi.stubEnv("SHORTCUT_TOKEN", "");
    expect((await post({ request: req("abc") })).status).toBe(500);
    vi.stubEnv("SHORTCUT_TOKEN", "abc");
    expect((await post({ request: req() })).status).toBe(401);
    expect((await post({ request: req("nope") })).status).toBe(401);
    const bad = await post({ request: req("abc", "not json") });
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { spoken: string }).spoken).toBeTruthy();
    expect((await post({ request: req("abc", '{"text":"","lat":41.79,"lng":-87.59}') })).status).toBe(400);
  });
});

describe("expressway routing (SPEC §5.3)", () => {
  it.each([
    [{ name: "Dan Ryan Expressway", ref: "I 90;I 94" }, "the Dan Ryan"],
    [{ name: "Kennedy Expressway" }, "the Kennedy"],
    [{ name: "Eisenhower Expressway", ref: "I 290" }, "the Eisenhower"],
    [{ name: "Stevenson Expressway", ref: "I 55" }, "the Stevenson"],
    [{ name: "Bishop Ford Freeway", ref: "I 94" }, "the Bishop Ford"],
    [{ name: "Edens Expressway", ref: "I 94" }, "the Edens"],
    [{ name: "Interstate 57" }, "I-57"],
    [{ name: "", ref: "I-55" }, "I-55"],
  ])("%o → %s", (road, spoken) => {
    expect(matchExpressway(road)?.spoken).toBe(spoken);
  });

  it("does not route city streets that share a name", () => {
    expect(matchExpressway({ name: "South Kennedy Avenue" })).toBeNull();
    expect(matchExpressway({ name: "East 55th Street" })).toBeNull();
    expect(matchExpressway({ name: "Stevenson Street" })).toBeNull();
    expect(matchExpressway({ name: "I-88", ref: "I 88" })).toBeNull();
  });
});

describe("text rules", () => {
  it("abbreviates street names", () => {
    expect(shortStreet("East 55th Street")).toBe("E 55th St");
    expect(shortStreet("South Woodlawn Avenue")).toBe("S Woodlawn Ave");
  });
  it("fallback classifier picks the category and urgency from keywords", () => {
    expect(fallbackClassify("huge pothole in the right lane").category).toBe("pothole");
    expect(fallbackClassify("huge pothole in the right lane").urgency).toBe(0.8);
    expect(fallbackClassify("black ice on the bridge").category).toBe("ice");
    expect(fallbackClassify("street light out on my block").category).toBe("streetlight");
    expect(fallbackClassify("someone dumped a mattress in the alley").category).toBe("trash");
    expect(fallbackClassify("rats near the garbage carts").category).toBe("rodents");
    expect(fallbackClassify("road hazard").category).toBe("pothole");
  });
  it("maps urgency to severity 1-5", () => {
    expect(urgencyToSeverity(0)).toBe(1);
    expect(urgencyToSeverity(0.5)).toBe(3);
    expect(urgencyToSeverity(1)).toBe(5);
    expect(urgencyToSeverity(7)).toBe(5);
  });
  it("says numbers in words up to ten", () => {
    expect(numberWord(2, true)).toBe("Two");
    expect(numberWord(10)).toBe("ten");
    expect(numberWord(1234)).toBe("1,234");
  });
});

describe("duplicates within 150 m", () => {
  const base = { category: "pothole", status: "reported", parent_id: null };
  const at = { lat: 41.7951, lng: -87.5875, category: "pothole" };
  it("finds the nearest open same-category report inside the radius", () => {
    const near = { ...base, id: "near", lat: 41.7951, lng: -87.5862 }; // ~108 m east
    const far = { ...base, id: "far", lat: 41.7951, lng: -87.5850 }; // ~207 m
    expect(findDuplicate([far, near], at, 150)?.report.id).toBe("near");
    expect(findDuplicate([far], at, 150)).toBeNull();
  });
  it("ignores other categories, fixed reports and +1 rows", () => {
    const c = [
      { ...base, id: "a", lat: at.lat, lng: at.lng, category: "trash" },
      { ...base, id: "b", lat: at.lat, lng: at.lng, status: "verified_fixed" },
      { ...base, id: "c", lat: at.lat, lng: at.lng, parent_id: "x" },
    ];
    expect(findDuplicate(c, at, 150)).toBeNull();
  });
});

describe("spoken templates (never AI)", () => {
  it("new report", () => {
    expect(spokenLine({ category: "pothole", street: "E 55th St", expressway: null, duplicate: null })).toBe(
      "Got it. Pothole near E 55th St. Logged as a new report.",
    );
  });
  it("+1 with others today (the SPEC example)", () => {
    expect(spokenLine({ category: "pothole", street: "E 55th St", expressway: null, duplicate: { othersToday: 2, othersTotal: 5 } })).toBe(
      "Got it. Pothole near E 55th St. Two other people reported this today.",
    );
  });
  it("+1 with nobody else today", () => {
    expect(spokenLine({ category: "pothole", street: "S Woodlawn Ave", expressway: null, duplicate: { othersToday: 0, othersTotal: 8 } })).toBe(
      "Got it. Pothole near S Woodlawn Ave. You joined eight neighbors already on this.",
    );
  });
  it("expressway goes to the state", () => {
    expect(spokenLine({ category: "pothole", street: "Dan Ryan Expy", expressway: { spoken: "the Dan Ryan" }, duplicate: null })).toBe(
      "Got it. That's on the Dan Ryan, so it goes to the state, not 311.",
    );
    expect(spokenLine({ category: "pothole", street: null, expressway: { spoken: "I-55" }, duplicate: { othersToday: 1, othersTotal: 1 } })).toBe(
      "Got it. That's on I-55, so it goes to the state, not 311. One other driver reported this today.",
    );
  });
  it("no street found", () => {
    expect(spokenLine({ category: "ice", street: null, expressway: null, duplicate: null })).toBe("Got it. Ice on the road. Logged as a new report.");
  });
});

describe("pipeline", () => {
  const now = new Date("2026-11-13T15:00:00Z"); // 9 am in Chicago
  function deps(over: Partial<VoiceDeps> = {}, nearby: Awaited<ReturnType<VoiceDeps["db"]["nearby"]>> = []) {
    const inserted: Record<string, unknown>[] = [];
    const d: VoiceDeps = {
      now: () => now,
      classify: async () => ({ category: "pothole", urgency: 0.8, title: "Deep pothole", crew_note: "Right lane", source: "ai", call: null }),
      geocode: async () => ({ street: "E 55th St", address: "E 55th St", expressway: null }),
      db: {
        nearby: async () => nearby,
        countChildren: async () => ({ today: 1, total: 3 }),
        insert: async (row) => {
          inserted.push(row);
          return { id: "new-uuid" };
        },
      },
      ...over,
    };
    return { d, inserted };
  }
  const input = VoiceInputSchema.parse({ text: "deep pothole right lane on 55th", lat: 41.7951, lng: -87.5875 });

  it("creates a new demo report with department and severity", async () => {
    const { d, inserted } = deps();
    const res = await handleVoiceReport(input, "shortcut", d);
    expect(res).toMatchObject({ action: "created", report_id: "new-uuid", department: "CDOT", routed_to_state: false });
    expect(res.spoken).toBe("Got it. Pothole near E 55th St. Logged as a new report.");
    expect(inserted[0]).toMatchObject({ is_demo: true, source: "shortcut", status: "reported", severity: 4, sr_type: "Pothole in Street Complaint" });
  });

  it("adds a +1 to an open duplicate within 150 m", async () => {
    const parent = { id: "parent-uuid", category: "pothole", status: "disputed", lat: 41.7951, lng: -87.5866, parent_id: null, demo_key: "m6", created_at: "2026-11-13T14:00:00Z", neighbors: 5 };
    const { d, inserted } = deps({}, [parent]);
    const res = await handleVoiceReport(input, "voice", d);
    expect(res).toMatchObject({ action: "plus_one", report_id: "parent-uuid", app_id: "m6" });
    // parent created today (1) + one child today = two others
    expect(res.spoken).toBe("Got it. Pothole near E 55th St. Two other people reported this today.");
    expect(inserted[0]).toMatchObject({ parent_id: "parent-uuid", is_demo: true, source: "voice" });
  });

  it("routes expressways to IDOT", async () => {
    const { d, inserted } = deps({ geocode: async () => ({ street: "Dan Ryan Expy", address: "Dan Ryan Expy", expressway: { spoken: "the Dan Ryan" } }) });
    const res = await handleVoiceReport(input, "shortcut", d);
    expect(res.department).toBe("IDOT");
    expect(res.routed_to_state).toBe(true);
    expect(res.spoken).toContain("goes to the state, not 311");
    expect(inserted[0]).toMatchObject({ department: "IDOT", sr_type: null });
  });

  it("skips the duplicate search outside Chicago", async () => {
    const nearby = vi.fn(async () => []);
    const { d } = deps({});
    d.db.nearby = nearby;
    await handleVoiceReport(VoiceInputSchema.parse({ text: "pothole", lat: 40.7, lng: -74 }), "shortcut", d);
    expect(nearby).not.toHaveBeenCalled();
  });

  it("start of today is midnight in Chicago", () => {
    expect(startOfChicagoDay(now)).toBe("2026-11-13T06:00:00.000Z");
  });
});

describe("network pieces (mocked)", () => {
  it("classifier falls back to keywords without an AI key, making no request", async () => {
    const res = await classifyVoice("black ice on the bridge");
    expect(res).toMatchObject({ category: "ice", source: "fallback" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("classifier makes no Jev call without an AI key", async () => {
    await classifyVoice("the light on my corner is out");
    expect(jev.querySystemOne).toHaveBeenCalledTimes(1);
  });

  /** Jev answers: a choice, a 0-indexed urgency score (probabilities per level), and a noul. */
  const jevAnswer = (category: string, urgencyProbs: number[], street = 0.97) => ({
    answers: {
      category: { type: "choice", choice: category, confidence: 0.9, probabilities: { [category]: 0.9 } },
      urgency: {
        type: "score",
        score: urgencyProbs.reduce((s, p, i) => s + p * i, 0),
        confidence: 0.7,
        probabilities: Object.fromEntries(urgencyProbs.map((p, i) => [String(i), p])),
        legend: Object.fromEntries(URGENCY_CRITERIA.map((c, i) => [String(i), c])),
      },
      street_problem: { type: "noul", noul: street },
    },
    model: "typesafe/jev-1.13",
    usage: { input_tokens: 80, output_tokens: 9 },
  });

  it("classifier uses Jev's answer (model typesafe/jev-1.13), title in code", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    // urgency = 0.5·0.5 + 0.5·0.8 = 0.65
    jev.querySystemOne.mockResolvedValue(jevAnswer("streetlight", [0, 0.5, 0.5, 0]));
    const res = await classifyVoice("the light on my corner is out, call 312-555-0199");
    expect(res).toMatchObject({ category: "streetlight", urgency: 0.65, title: "Streetlight out", source: "ai" });
    expect(res.call).toMatchObject({ fn: "voice-report", model: "typesafe/jev-1.13", ok: true, input_tokens: 80, output_tokens: 9 });
    expect(fetch).not.toHaveBeenCalled();
    const [payload, opts] = jev.querySystemOne.mock.calls[0]!;
    expect(payload.model).toBe("typesafe/jev-1.13");
    expect(payload.questions.category.type).toBe("choice");
    expect(Object.keys(payload.questions.category.criteria)).toContain("pothole");
    expect(payload.questions.urgency).toMatchObject({ type: "score", criteria: URGENCY_CRITERIA });
    expect(payload.questions.street_problem.type).toBe("noul");
    expect(payload.state).toEqual({ spoken_report: "the light on my corner is out, call [phone]" });
    expect(res.crew_note).not.toContain("555");
    expect(opts.signal).toBeInstanceOf(AbortSignal);
  });

  it("caps urgency when Jev says it is not a street problem", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    jev.querySystemOne.mockResolvedValue(jevAnswer("pothole", [0, 0, 0, 1], 0.1));
    expect((await classifyVoice("what's the weather")).urgency).toBe(0.2);
  });

  it("classifier falls back to keywords on an invalid Jev answer", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    jev.querySystemOne.mockResolvedValue(jevAnswer("volcano", [0, 1, 0, 0]));
    const res = await classifyVoice("black ice on the bridge");
    expect(res).toMatchObject({ category: "ice", urgency: 0.7, source: "fallback" });
    expect(res.call).toMatchObject({ ok: false, model: "typesafe/jev-1.13" });
  });

  it("classifier falls back to keywords after the 8 s timeout", async () => {
    vi.useFakeTimers();
    try {
      vi.stubEnv("LOVABLE_API_KEY", "test-key");
      jev.querySystemOne.mockImplementation(() => new Promise(() => {}));
      const pending = classifyVoice("huge pothole in the right lane");
      await vi.advanceTimersByTimeAsync(8_000);
      const res = await pending;
      expect(res).toMatchObject({ category: "pothole", urgency: 0.8, source: "fallback" });
      expect(res.call).toMatchObject({ ok: false, fn: "voice-report" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("reverse geocode reads the road and detects an expressway ref", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ address: { road: "Dan Ryan Expressway" }, namedetails: { ref: "I 90;I 94" } }), { status: 200 }));
    const place = await reverseGeocode(41.8, -87.63, f as unknown as typeof fetch);
    expect(place.street).toBe("Dan Ryan Expy");
    expect(place.expressway?.spoken).toBe("the Dan Ryan");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("nominatim.openstreetmap.org/reverse");
    expect((init.headers as Record<string, string>)["user-agent"]).toBe("Fix311-demo/0.1");
  });

  it("reverse geocode failure returns no street after trying nearby points", async () => {
    const f = vi.fn(async () => new Response("", { status: 503 }));
    const place = await reverseGeocode(41.8, -87.63, f as unknown as typeof fetch);
    expect(place).toEqual({ street: null, address: null, expressway: null });
    expect(f).toHaveBeenCalledTimes(3);
  });

  it("a plaza with no road falls back to a nearby street", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ name: "", address: { suburb: "Hyde Park" } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ address: { road: "South Woodlawn Avenue" } }), { status: 200 }));
    const place = await reverseGeocode(41.78893, -87.59553, f as unknown as typeof fetch);
    expect(place.street).toBe("S Woodlawn Ave");
    expect(f).toHaveBeenCalledTimes(2);
  });
});
