import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// In-memory stand-in for the service-role tables (adminTable). Each test seeds `db`.
type Row = Record<string, unknown>;
const db: Record<string, Row[]> = {};
const writes: { table: string; op: string; row: Row }[] = [];

function query(table: string, rows: Row[]) {
  let out = [...rows];
  const q = {
    eq(c: string, v: unknown) { out = out.filter((r) => r[c] === v); return q; },
    neq(c: string, v: unknown) { out = out.filter((r) => r[c] !== v); return q; },
    in(c: string, v: unknown[]) { out = out.filter((r) => v.includes(r[c])); return q; },
    is(c: string, v: null) { out = out.filter((r) => (r[c] ?? null) === v); return q; },
    not() { return q; },
    gte(c: string, v: unknown) { out = out.filter((r) => String(r[c] ?? "") >= String(v)); return q; },
    order() { return q; },
    limit(n: number) { out = out.slice(0, n); return q; },
    maybeSingle() { return Promise.resolve({ data: out[0] ?? null, error: null }); },
    then(res: (v: { data: Row[]; error: null }) => unknown) { return Promise.resolve({ data: out, error: null }).then(res); },
  };
  void table;
  return q;
}

vi.mock("./db.server", () => ({
  isUuid: (id: string) => /^[0-9a-f-]{36}$/i.test(id),
  adminTable: async (name: string) => ({
    select: () => query(name, db[name] ?? []),
    insert: (row: Row) => { writes.push({ table: name, op: "insert", row }); (db[name] ??= []).push(row); return query(name, []); },
    update: (row: Row) => {
      writes.push({ table: name, op: "update", row });
      return { eq: (c: string, v: unknown) => { for (const r of db[name] ?? []) if (r[c] === v) Object.assign(r, row); return Promise.resolve({ data: [], error: null }); } };
    },
    upsert: (row: Row) => { writes.push({ table: name, op: "upsert", row }); return query(name, []); },
  }),
}));

const { runDraftWorkOrder } = await import("./draft-work-order.server");
const { runSafetyScore } = await import("./safety-score.server");
const { runVerifyPhoto } = await import("./verify-photo.server");
const { DRAFT_MODEL, SAFETY_MODEL, VERIFY_MODEL } = await import("./models");
const { estimate } = await import("@/lib/blocks");

function mockModel(json: unknown, usage: Row = { input_tokens: 900, output_tokens: 120, cache_read_input_tokens: 600 }) {
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
    if (String(url).includes("ai.gateway.lovable.dev")) {
      return new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify(json) }], stop_reason: "end_turn", usage }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("nope", { status: 404 }); // photo fetches: none available in tests
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
const modelCalls = (m: ReturnType<typeof mockModel>) =>
  m.mock.calls.filter(([u]) => String(u).includes("ai.gateway.lovable.dev")).map(([, init]) => JSON.parse(String((init as RequestInit).body)));

beforeEach(() => {
  for (const k of Object.keys(db)) delete db[k];
  writes.length = 0;
  vi.stubEnv("LOVABLE_API_KEY", "");
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("Unmocked fetch in test"); }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const aiDraft = {
  treatment: "resurface",
  quantities: { overlay: 2000, markings: 1, ada: 2, patch: 0 },
  rationale: ["17 pothole reports this year", "Patched four times since 2024", "Curb lane is a bike route"],
  alternative: { treatment: "patch", quantities: { overlay: 0, markings: 0, ada: 0, patch: 1 }, note: "Likely to fail within a season" },
  days_on_site: 3,
};

describe("draft-work-order", () => {
  it("asks Sonnet for treatment + quantities and prices them in code", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    const m = mockModel(aiDraft);
    const res = await runDraftWorkOrder(
      { block_id: "b-woodlawn-5800" },
      { origins: [], rows: [], workOrders: new Map(), unitCosts: { overlay: 42, markings: 3500, ada: 6000, patch: 2100 } },
    );
    expect(res.source).toBe("ai");
    const [sent] = modelCalls(m);
    expect(sent.model).toBe(DRAFT_MODEL);
    expect(sent.output_config.effort).toBe("low");
    expect(sent.output_config.format.type).toBe("json_schema");
    expect(sent.system[1].cache_control).toEqual({ type: "ephemeral" });
    // 2,000 × $42 + $3,500 + 2 × $6,000 = $99,500; +10% = $109,450; × 1.02 calibration = $111,639
    expect(res.draft!.estimate.total).toBe(111_639);
    expect(res.draft!.estimate.total).toBe(estimate("resurface", { overlay: 2000, markings: 1, ada: 2 }).total);
    expect(res.draft!.alternative.cost).toBe(estimate("patch", { patch: 1 }).total);
    const saved = writes.find((w) => w.table === "work_orders" && w.op === "upsert")!.row;
    expect(saved).toMatchObject({ status: "draft", ai_model: DRAFT_MODEL, ai_treatment: "resurface", estimate_total: 111_639, is_demo: true });
    expect(saved["ai_reports_hash"]).toBeTruthy();
  });

  it("makes no call when the saved AI draft is current, or when the block is in the plan", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    const m = mockModel(aiDraft);
    const first = await runDraftWorkOrder({ block_id: "b-woodlawn-5800" }, { origins: [], rows: [], workOrders: new Map() });
    const hash = writes[0]!.row["ai_reports_hash"] as string;
    const again = await runDraftWorkOrder(
      { block_id: "b-woodlawn-5800" },
      { origins: [], rows: [], workOrders: new Map([["b-woodlawn-5800", { block_id: "b-woodlawn-5800", status: "draft", ai_model: DRAFT_MODEL, ai_reports_hash: hash }]]) },
    );
    const planned = await runDraftWorkOrder(
      { block_id: "b-woodlawn-5800" },
      { origins: [], rows: [], workOrders: new Map([["b-woodlawn-5800", { block_id: "b-woodlawn-5800", status: "in_plan", ai_model: null, ai_reports_hash: null }]]) },
    );
    expect(first.source).toBe("ai");
    expect(again.source).toBe("saved");
    expect(planned.source).toBe("saved");
    expect(modelCalls(m)).toHaveLength(1);
  });

  it("redrafts when the block's open reports change", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    mockModel(aiDraft);
    await runDraftWorkOrder({ block_id: "b-woodlawn-5800" }, { origins: [], rows: [], workOrders: new Map() });
    const before = writes[0]!.row["ai_reports_hash"];
    const newReport = { id: "9b1d0f9e-1c2d-4e5f-8a9b-0c1d2e3f4a5b", demo_key: null, category: "pothole", status: "reported", title: "New pothole", crew_note: null, neighbors: 1, lat: 41.7889, lng: -87.5958, photo_url: null, parent_id: null, kind: null };
    await runDraftWorkOrder({ block_id: "b-woodlawn-5800" }, { origins: [], rows: [newReport], workOrders: new Map() });
    expect(writes[1]!.row["ai_reports_hash"]).not.toBe(before);
  });

  it("falls back (no write) on invalid or absurd output, and makes no request without a key", async () => {
    const none = await runDraftWorkOrder({ block_id: "b-woodlawn-5800" }, { origins: [], rows: [], workOrders: new Map() });
    expect(none.source).toBe("fallback");
    expect(none.call).toBeNull();

    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    mockModel({ ...aiDraft, quantities: { overlay: 999_999, markings: 1, ada: 2, patch: 0 } });
    const absurd = await runDraftWorkOrder({ block_id: "b-woodlawn-5800" }, { origins: [], rows: [], workOrders: new Map() });
    expect(absurd.source).toBe("fallback");
    expect(absurd.fallback_reason).toBe("invalid_json");
    expect(writes.filter((w) => w.table === "work_orders")).toHaveLength(0);
  });
});

describe("safety-score", () => {
  const report = { id: "5f0c3f5e-8a3b-4d4c-9b1e-2a6f7c8d9e01", demo_key: null, title: "Pothole in curb lane", crew_note: "2 ft wide, 4 in deep, bike lane", category: "pothole", address: "S Woodlawn Ave", parent_id: null, safety_score: null, safety_reason: null };

  it("scores a new report once from the row's own text and saves it", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    db["reports"] = [{ ...report }];
    const m = mockModel({ score: 0.72, reason: "Deep hole in a bike lane" });
    const res = await runSafetyScore({ report_id: report.id });
    expect(res).toMatchObject({ source: "ai", score: 0.72, reason: "Deep hole in a bike lane" });
    const [sent] = modelCalls(m);
    expect(sent.model).toBe(SAFETY_MODEL);
    expect(sent.messages[0].content[0].text).toContain("Crew note: 2 ft wide");
    expect(db["reports"]![0]).toMatchObject({ safety_score: 0.72, safety_model: SAFETY_MODEL });
    const again = await runSafetyScore({ report_id: report.id });
    expect(again.source).toBe("saved");
    expect(modelCalls(m)).toHaveLength(1);
  });

  it("never calls AI for a +1, an unknown id, or an out-of-range answer", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    db["reports"] = [{ ...report, parent_id: "x" }];
    const m = mockModel({ score: 3, reason: "x" });
    expect((await runSafetyScore({ report_id: report.id })).fallback_reason).toBe("plus_one");
    expect((await runSafetyScore({ report_id: "m404" })).fallback_reason).toBe("not_found");
    db["reports"] = [{ ...report }];
    const bad = await runSafetyScore({ report_id: report.id });
    expect(bad.fallback_reason).toBe("invalid_json");
    expect(db["reports"]![0]!["safety_score"]).toBeNull();
    expect(modelCalls(m)).toHaveLength(1);
  });
});

describe("verify-photo", () => {
  const hero = { id: "c8a1a1d2-3b4c-4d5e-8f60-718293a4b5c6", demo_key: "m1", lat: 41.78962, lng: -87.59642, photo_url: null, category: "pothole" };
  const input = {
    report_id: "m1",
    verdict: "still_broken" as const,
    image_base64: "x".repeat(200),
    media_type: "image/jpeg" as const,
    lat: 41.7896,
    lng: -87.5964,
    device_id: "device-123",
  };

  it("rejects a vote taken more than 75 m away, with no AI call and no row", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    db["reports"] = [hero];
    const m = mockModel({ still_visible: true, confidence: 0.9, label: "pothole still visible" });
    const res = await runVerifyPhoto({ ...input, lat: 41.7930, lng: -87.5964 }, { origins: [] });
    expect(res).toMatchObject({ accepted: false, rejected_reason: "too_far" });
    expect(modelCalls(m)).toHaveLength(0);
    expect(writes).toHaveLength(0);
  });

  it("records the vote even when the original photo can't be fetched (AI check skipped)", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    db["reports"] = [hero];
    const m = mockModel({ still_visible: true, confidence: 0.9, label: "pothole still visible" });
    const res = await runVerifyPhoto(input, { origins: [] });
    expect(res.accepted).toBe(true);
    expect(res.ai).toBeNull();
    expect(res.ai_fallback_reason).toBe("no_original_photo");
    expect(modelCalls(m)).toHaveLength(0);
    expect(writes.find((w) => w.table === "verifications")!.row).toMatchObject({ verdict: "still_broken", device_id: "device-123", ai_label: null });
  });

  it("compares the photos with Haiku vision and saves the AI label", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    db["reports"] = [hero];
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      if (String(url).includes("ai.gateway.lovable.dev")) {
        return new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify({ still_visible: true, confidence: 0.86, label: "Pothole still visible" }) }], stop_reason: "end_turn", usage: {} }), { status: 200 });
      }
      return new Response(png, { status: 200, headers: { "content-type": "image/png" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const res = await runVerifyPhoto(input, { origins: ["https://example.test"] });
    expect(res.ai).toEqual({ still_visible: true, confidence: 0.86, label: "pothole still visible", source: "ai" });
    const sent = fetchMock.mock.calls.filter(([u]) => String(u).includes("gateway")).map(([, i]) => JSON.parse(String((i as RequestInit).body)))[0];
    expect(sent.model).toBe(VERIFY_MODEL);
    expect(sent.messages[0].content.filter((b: { type: string }) => b.type === "image")).toHaveLength(2);
    expect(writes.find((w) => w.table === "verifications")!.row).toMatchObject({ ai_still_visible: true, ai_label: "pothole still visible", ai_model: VERIFY_MODEL });
  });

  it("reuses the saved check for the same device within 10 minutes (no second AI call)", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    db["reports"] = [hero];
    db["verifications"] = [
      { id: "v1", report_id: hero.id, device_id: "device-123", created_at: new Date().toISOString(), ai_still_visible: true, ai_confidence: 0.8, ai_label: "pothole still visible" },
    ];
    const m = mockModel({ still_visible: false, confidence: 0.9, label: "looks fixed" });
    const res = await runVerifyPhoto(input, { origins: [] });
    expect(res.ai?.label).toBe("pothole still visible");
    expect(modelCalls(m)).toHaveLength(0);
    expect(writes).toHaveLength(0);
  });
});
