import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("./log.server", () => ({ logAiCall: async (entry: unknown) => console.log("[ai-call]", JSON.stringify(entry)) }));

import { runAnalyzePhoto, cachedIntake } from "./analyze-photo.server";
import { runPriorityBrief } from "./priority-brief.server";
import { fallbackBrief } from "./brief";
vi.mock("@/integrations/supabase/client.server", () => { throw new Error("No test database"); });
import { INTAKE_MODEL } from "./models";

vi.mock("@lovable.dev/ai-gateway", () => ({ generateMessage: async (payload: unknown, opts: { signal: AbortSignal }) => {
  if (!process.env["LOVABLE_API_KEY"]) throw new Error("LOVABLE_API_KEY is not set");
  const r = await fetch("https://ai.gateway.lovable.dev/v1/messages", { method: "POST", body: JSON.stringify(payload), signal: opts.signal });
  return r.json();
} }));
const photo = { image_base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB", media_type: "image/png" as const, lat: 41.7896, lng: -87.5964, city_id: "chicago" };

const okIntake = {
  category: "pothole",
  sr_type: "Pothole in Street Complaint",
  department: "CDOT",
  severity: 4,
  severity_reason: "Deep, in the curb lane",
  hazard_to: "bikes",
  size: { width_in: 24, depth_in: 4 },
  reasons: { category: "Dark depression, broken edges", size: "Compared to curb height" },
  title: "Pothole in curb lane",
  crew_note: "About 2 ft wide, 4 in deep, curb lane on a bike route.",
  confidence: 0.86,
  is_city_issue: true,
};

function mockAnthropic(body: unknown, status = 200) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

// Never make real network calls from tests: blank the gateway key (a sandbox may have one set)
// and block fetch unless a test mocks it.
beforeEach(() => {
  vi.stubEnv("LOVABLE_API_KEY", "");
  vi.stubGlobal("fetch", vi.fn(async () => {
    throw new Error("Unmocked fetch in test");
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("analyze-photo", () => {
  it("falls back to the cached tile result with no API key, making no request", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "");
    const fetchMock = mockAnthropic({});
    const res = await runAnalyzePhoto({ ...photo, hint_category: "streetlight" });
    expect(res.source).toBe("cached_fallback");
    expect(res.result.sr_type).toBe("Street Light Out Complaint");
    expect(res.call?.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends a cached system block + structured output schema to Haiku and parses the result", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    const fetchMock = mockAnthropic({
      content: [{ type: "text", text: "```json\n" + JSON.stringify(okIntake) + "\n```" }],
      stop_reason: "end_turn",
      usage: { input_tokens: 900, output_tokens: 180, cache_read_input_tokens: 1400, cache_creation_input_tokens: 0 },
    });
    const res = await runAnalyzePhoto({ ...photo, report_id: "m1" });
    expect(res.source).toBe("ai");
    expect(res.result.severity).toBe(4);
    expect(res.result.hazard_to).toBe("bikes");
    expect(res.call).toMatchObject({ fn: "analyze-photo", model: INTAKE_MODEL, ok: true, cache_read_input_tokens: 1400 });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://ai.gateway.lovable.dev/v1/messages");
    const sent = JSON.parse(String(init.body));
    expect(sent.model).toBe(INTAKE_MODEL);
    expect(sent.system).toHaveLength(2);
    expect(sent.system[1].cache_control).toEqual({ type: "ephemeral" });
    expect(sent.system[1].text).toContain("Pothole in Street Complaint");
    expect(sent.output_config.format.type).toBe("json_schema");
    expect(sent).not.toHaveProperty("temperature");

  });

  it("rejects an invented sr_type and falls back", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    mockAnthropic({ content: [{ type: "text", text: JSON.stringify({ ...okIntake, sr_type: "Road Crater Emergency" }) }], stop_reason: "end_turn", usage: {} });
    const res = await runAnalyzePhoto({ ...photo, hint_category: "pothole" });
    expect(res.source).toBe("cached_fallback");
    expect(res.fallback_reason).toBe("unknown_sr_type");
    expect(res.call?.ok).toBe(true); // the call still happened and is logged
  });

  it("times out at 8 s and falls back", async () => {
    vi.useFakeTimers();
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))),
      ),
    );
    const p = runAnalyzePhoto({ ...photo, hint_category: "ice" });
    await vi.advanceTimersByTimeAsync(8_001);
    const res = await p;
    vi.useRealTimers();
    expect(res.source).toBe("cached_fallback");
    expect(res.fallback_reason).toBe("timeout");
    expect(res.result.sr_type).toBe("Ice and Snow Removal Request");
  });

  it("cached results carry severity and hazard_to for every tile", () => {
    for (const c of ["pothole", "streetlight", "trash", "rodents", "ice", "graffiti"] as const) {
      const r = cachedIntake(c);
      expect(r.severity).toBeGreaterThanOrEqual(1);
      expect(["cars", "bikes", "pedestrians"]).toContain(r.hazard_to);
    }
  });
});

describe("priority-brief", () => {
  const input = {
    report_id: "m1",
    hash: "abc123",
    title: "Pothole in curb lane",
    address: "S Woodlawn Ave & E 58th St",
    score: 78,
    urgent: true,
    urgent_rules: ["City said fixed, 3 neighbors say no", "Open more than twice as long as usual"],
    reasons: [
      { component: "danger", points: 28.8, text: "Severity 4 of 5, risk to bikes", source: "ai_photo" },
      { component: "trust", points: 20, text: "City said fixed, 3 neighbors say no", source: "status" },
      { component: "overdue", points: 20, text: "Open 23 days (usually 7)", source: "city_data" },
    ],
  };

  it("returns one AI sentence", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    mockAnthropic({
      content: [{ type: "text", text: JSON.stringify({ sentence: "The City marked this pothole fixed, but three neighbors sent photos showing it is still there after 23 days." }) }],
      stop_reason: "end_turn",
      usage: { input_tokens: 200, output_tokens: 40 },
    });
    const res = await runPriorityBrief(input);
    expect(res.source).toBe("ai");
    expect(res.sentence.split(". ").length).toBe(1);
    expect(res.call?.fn).toBe("priority-brief");
  });

  it("falls back to a sentence built from the formula's own reasons", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "");
    const res = await runPriorityBrief(input);
    expect(res.source).toBe("fallback");
    expect(res.sentence).toBe(
      "Pothole in curb lane is near the top because City said fixed, 3 neighbors say no, open more than twice as long as usual and severity 4 of 5, risk to bikes.",
    );
    expect(fallbackBrief({ title: "X", urgent_rules: [], reasons: [] })).toBe("X has no urgent signals right now.");
  });
});

describe('requested intake confidence retry', () => {
  it('retries once with Sonnet 5 only below 0.6', async () => {
    vi.stubEnv('LOVABLE_API_KEY', 'test-key');
    const m = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ ...okIntake, confidence: 0.59 }) }], stop_reason: 'end_turn', usage: {} })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ ...okIntake, confidence: 0.9 }) }], stop_reason: 'end_turn', usage: {} })));
    vi.stubGlobal('fetch', m);
    const res = await runAnalyzePhoto(photo);
    expect(m).toHaveBeenCalledTimes(2);
    expect(JSON.parse(m.mock.calls[0]?.[1]?.body).model).toBe('anthropic/claude-haiku-4-5');
    expect(JSON.parse(m.mock.calls[1]?.[1]?.body).model).toBe('anthropic/claude-sonnet-5');
    expect(res.result.confidence).toBe(0.9);
  });
  it('does not retry at exactly 0.6', async () => {
    vi.stubEnv('LOVABLE_API_KEY', 'test-key');
    const m = mockAnthropic({ content: [{ type: 'text', text: JSON.stringify({ ...okIntake, confidence: 0.6 }) }], stop_reason: 'end_turn', usage: {} });
    await runAnalyzePhoto(photo);
    expect(m).toHaveBeenCalledTimes(1);
  });
});

it('priority sentence timeout falls back after eight seconds', async () => {
  vi.useFakeTimers();
  try {
    vi.stubEnv('LOVABLE_API_KEY', 'test-key');
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    const pending = runPriorityBrief({ kind: 'project', report_id: 'test', hash: 'test', title: 'Pothole', address: 'Chicago', score: 70, urgent: true, urgent_rules: ['Risk to bikes'], reasons: [] });
    await vi.advanceTimersByTimeAsync(8000);
    const result = await pending;
    expect(result.source).toBe('fallback'); expect(result.sentence).toContain('Risk to bikes'.toLowerCase()); expect(result.call?.ms).toBe(8000);
  } finally { vi.useRealTimers(); }
});
