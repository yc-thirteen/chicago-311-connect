import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AI_DRAFT_TREATMENTS, BLOCKS, estimate } from "./blocks";
import { HYDE_PARK_MARKERS } from "./demo-content";
import { DEFAULT_WEIGHTS, URGENT_SCORE, type PriorityInput } from "./priority";
import { priorityInputsFor } from "./priority-seed";
import { formatCostRange, inputForBlock } from "./prediction";
import { generateRepairHistory, SEED_BLOCK_IDS } from "./repair-history-seed";
import { autoSelectIds, blockIdOf, buildQueue, placesNearBlock, predictionInputFor, projectBriefInput, projectUrgencyInput, selectionSummary, TYPE_COLOR, whySentences, PROJECT_TYPES } from "./priority-queue";
import { fallbackBrief, PriorityBriefInputSchema } from "./ai/brief";
import { DRAFT_JSON_SCHEMA } from "./ai/draft";
import { runPriorityBrief } from "./ai/priority-brief.server";

const history = generateRepairHistory();
const queue = buildQueue({ blocks: BLOCKS, markers: HYDE_PARK_MARKERS, inputs: priorityInputsFor(HYDE_PARK_MARKERS), weights: DEFAULT_WEIGHTS, history });
const hero = BLOCKS.find((b) => b.id === "b-woodlawn-5800")!;

describe("queue", () => {
  it("ranks every block with open reports, highest score first, ranks 1..n", () => {
    expect(queue).toHaveLength(BLOCKS.length);
    expect(queue.map((p) => p.rank)).toEqual(queue.map((_, i) => i + 1));
    for (let i = 1; i < queue.length; i++) expect(queue[i - 1]!.urgency.score).toBeGreaterThanOrEqual(queue[i]!.urgency.score);
  });

  it("the hero block (S Woodlawn Ave & E 58th) is first and urgent, with its live report folded in", () => {
    const top = queue[0]!;
    expect(top.id).toBe(hero.id);
    expect(top.urgency.urgent).toBe(true);
    expect(top.input).toMatchObject({ disputed: true, bikeLane: true, signatures: 7, stillBroken: 3, daysWaiting: 23 });
  });

  it("several, but not all, projects are urgent", () => {
    const urgent = queue.filter((p) => p.urgency.score >= URGENT_SCORE).length;
    expect(urgent).toBeGreaterThanOrEqual(2);
    expect(urgent).toBeLessThan(queue.length / 2);
  });

  it("each project carries a type with a color and an AI prediction in en-US", () => {
    for (const p of queue) {
      expect(TYPE_COLOR[p.type]).toMatch(/^#/);
      expect(p.prediction.costMid).toBeGreaterThan(0);
      expect(formatCostRange(p.prediction)).toMatch(/^\$[\d,]+K/);
    }
  });

  it("filters by type", () => {
    const side = buildQueue({ blocks: BLOCKS, markers: HYDE_PARK_MARKERS, inputs: [], weights: DEFAULT_WEIGHTS, history, types: ["sidewalks"] });
    expect(side.length).toBeGreaterThan(0);
    expect(side.every((p) => p.type === "sidewalks")).toBe(true);
  });

  it("a new report on a block adds one report; a petition on it raises the petition points", () => {
    const fresh: PriorityInput = {
      id: "new-1",
      category: "pothole",
      status: "reported",
      severity: 5,
      hazardTo: "cars",
      srType: null,
      daysOpen: 0,
      typicalDays: null,
      neighbors: 1,
      signatures: 9,
      stillBrokenVerifications: 0,
      nearPlaces: [],
      onArterial: false,
      weatherAlertActive: false,
    };
    const ellis = BLOCKS.find((b) => b.id === "b-ellis-5500")!;
    const before = projectUrgencyInput(ellis, []);
    const after = projectUrgencyInput(ellis, [fresh]);
    expect(after.reports).toBe(before.reports + 1);
    expect(after.severity).toBe(5);
    expect(after.signatures).toBe(9);
  });

  it("blockIdOf uses markerIds first, then the block rectangle", () => {
    expect(blockIdOf({ id: "m1", lat: 0, lng: 0 }, BLOCKS)).toBe(hero.id);
    expect(blockIdOf({ id: "zz", lat: 41.788, lng: -87.5964 }, BLOCKS)).toBe(hero.id);
    expect(blockIdOf({ id: "zz", lat: 41.7, lng: -87.7 }, BLOCKS)).toBeNull();
  });

  it("places within 150 m of the block edge count (Bret Harte school next to S Lake Park Ave)", () => {
    const lakePark = BLOCKS.find((b) => b.id === "b-lakepark-5500")!;
    expect(placesNearBlock(lakePark).some((p) => p.id === "bret-harte")).toBe(true);
  });

  it("edited quantities change the prediction size", () => {
    expect(predictionInputFor(hero).size).toBe(hero.draft.quantities.overlay);
    expect(predictionInputFor(hero, { overlay: 3_000 }).size).toBe(3_000);
    const lights = BLOCKS.find((b) => b.id === "b-60th-ellis-woodlawn")!;
    expect(predictionInputFor(lights, { light: 9 })).toMatchObject({ type: "streetlights", size: 9 });
    const trees = BLOCKS.find((b) => b.id === "b-dorchester-5400")!;
    expect(predictionInputFor(trees, { removal: 2 })).toMatchObject({ type: "trees", size: 5 });
    const side = BLOCKS.find((b) => b.id === "b-kimbark-5600")!;
    expect(predictionInputFor(side, { sidewalk: 600 })).toMatchObject({ type: "sidewalks", size: 600 + 2 * 350 });
  });
});

describe("every repair type", () => {
  it("the queue has Road, Streetlights, Trees and Sidewalks projects", () => {
    for (const t of PROJECT_TYPES) expect(queue.some((p) => p.type === t), t).toBe(true);
  });

  it("keeps the story: the hero first with ~81, the same top-3 urgent set", () => {
    expect(queue[0]!.id).toBe(hero.id);
    expect(queue[0]!.urgency.score).toBe(81);
    expect(queue.slice(0, 3).map((p) => p.id)).toEqual(["b-woodlawn-5800", "b-stony-5600", "b-53rd-kimbark-dorchester"]);
    expect(queue.filter((p) => p.urgency.urgent).map((p) => p.type)).toEqual(["road", "road", "road"]);
  });

  it("streetlight, tree and sidewalk projects land mid-list with predictions from similar past repairs", () => {
    const fresh = queue.filter((p) => !SEED_BLOCK_IDS.includes(p.id));
    expect(fresh).toHaveLength(5);
    for (const p of fresh) {
      expect(p.rank).toBeGreaterThan(3);
      expect(p.urgency.score).toBeLessThan(70);
      expect(p.prediction.matches).toBeGreaterThanOrEqual(5);
      expect(p.prediction.similar).toHaveLength(3);
      expect(p.prediction.similar.every((r) => r.type === p.type)).toBe(true);
      // The code estimate (unit costs) and the AI prediction agree within ~40%.
      const est = estimate(p.block.draft.treatment, p.block.draft.quantities).total;
      expect(Math.abs(est - p.prediction.costMid) / est).toBeLessThan(0.4);
    }
  });

  it("maps each new treatment to its history type and size unit", () => {
    const by = (id: string) => inputForBlock(BLOCKS.find((b) => b.id === id)!);
    expect(by("b-60th-ellis-woodlawn")).toMatchObject({ type: "streetlights", size: 7, month: 1 });
    expect(by("b-dorchester-5400")).toMatchObject({ type: "trees", size: 6, month: 3 });
    expect(by("b-kimbark-5600")).toMatchObject({ type: "sidewalks", size: 1_900, month: 5 });
  });

  it("only street work goes to the AI draft step; the seeded history ignores the new blocks", () => {
    expect(AI_DRAFT_TREATMENTS).toEqual(["resurface", "patch", "ramps"]);
    const props = DRAFT_JSON_SCHEMA["properties"] as { treatment: { enum: string[] } };
    expect(props.treatment.enum).toEqual(["resurface", "patch", "ramps"]);
    const fresh = BLOCKS.filter((b) => !SEED_BLOCK_IDS.includes(b.id)).map((b) => b.id);
    expect(history.some((r) => fresh.includes(r.areaId))).toBe(false);
    expect(history).toHaveLength(400);
  });
});

describe("Why is this urgent? (project brief)", () => {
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

  const input = projectBriefInput(queue[0]!, queue.length);

  it("sends the 6 urgency components with their points, and the rank", () => {
    expect(PriorityBriefInputSchema.parse(input)).toBeTruthy();
    expect(input).toMatchObject({ report_id: hero.id, kind: "project", rank: 1, total: queue.length, score: 81, urgent: true });
    expect(input.components!.map((c) => c.component)).toEqual(["severity", "reports", "waiting", "safety", "petition", "disputed"]);
    expect(input.components!.find((c) => c.component === "disputed")).toMatchObject({ points: 10, max: 10 });
    expect(input.components!.find((c) => c.component === "safety")!.detail).toBe("Near the Midway");
    // The queue's reason chip leads.
    expect(input.reasons[0]!.component).toBe("disputed");
  });

  it("hash is stable, and changes when the facts or the rank change", () => {
    expect(projectBriefInput(queue[0]!, queue.length).hash).toBe(input.hash);
    expect(projectBriefInput(queue[0]!, queue.length + 1).hash).not.toBe(input.hash);
    expect(projectBriefInput({ ...queue[0]!, input: { ...queue[0]!.input, signatures: 8 } }, queue.length).hash).not.toBe(input.hash);
  });

  it("falls back to a formula sentence from the components when the AI is unavailable", async () => {
    const res = await runPriorityBrief(input);
    expect(res.source).toBe("fallback");
    // The gateway SDK helper logs a failed attempt when no key is set (or makes no call).
    expect(res.call === null || res.call.ok === false).toBe(true);
    expect(res.sentence).toBe(
      `S Woodlawn Ave, 58th–59th ranks #1 of ${queue.length} with 81 of 100 points: marked complete but still broken (10 pts), severe damage in photos (20 pts) and ${queue[0]!.input.reports} reports (20 pts).`,
    );
    expect(fallbackBrief(input)).toBe(res.sentence);
  });

  it("a streetlight project's fallback names its safety fact", () => {
    const lights = queue.find((p) => p.id === "b-60th-ellis-woodlawn")!;
    expect(fallbackBrief(projectBriefInput(lights, queue.length))).toMatch(/safety risk \(dark crosswalk\) \(18 pts\)/);
  });
});

describe("AI auto-select urgent", () => {
  it(`selects every project scoring ${URGENT_SCORE}+ that isn't selected, in rank order`, () => {
    const ids = autoSelectIds(queue, new Set());
    expect(ids).toEqual(queue.filter((p) => p.urgency.score >= URGENT_SCORE).map((p) => p.id));
    expect(ids[0]).toBe(hero.id);
    expect(autoSelectIds(queue, new Set([hero.id]))).not.toContain(hero.id);
  });
});

describe("selection summary", () => {
  it("adds predicted cost (costMid) and crew-days, with no cap", () => {
    const all = new Set(queue.map((p) => p.id));
    const s = selectionSummary(queue, all);
    expect(s.count).toBe(queue.length);
    expect(s.cost).toBe(queue.reduce((t, p) => t + p.prediction.costMid, 0));
    expect(s.crewDays).toBe(queue.reduce((t, p) => t + p.prediction.daysOnSite, 0));
    expect(s.petitionsCovered).toBe(s.petitionsTotal);
  });

  it("saved plan amounts win when given", () => {
    expect(selectionSummary(queue, new Set([hero.id]), () => 1_000).cost).toBe(1_000);
  });
});

describe("why the AI ranked these first", () => {
  it("is three sentences computed from the data", () => {
    const [a, b, c] = whySentences(queue, new Set());
    const top = queue[0]!;
    expect(a).toBe(
      `S Woodlawn Ave, 58th–59th ranks first with ${top.urgency.score} of 100 points, mainly because the City marked it complete but neighbors say it is still broken.`,
    );
    const petitions = queue.filter((p) => p.input.signatures > 0).length;
    expect(b).toBe(`Nothing is selected yet, so 0 of ${petitions} neighbor petitions are covered.`);
    expect(c).toMatch(/^\d+ of the top 10 are safety-risk locations/);
  });

  it("updates with the selection", () => {
    const sel = new Set(autoSelectIds(queue, new Set()));
    const covered = queue.filter((p) => p.input.signatures > 0 && sel.has(p.id)).length;
    const total = queue.filter((p) => p.input.signatures > 0).length;
    expect(whySentences(queue, sel)[1]).toBe(`The ${sel.size} selected projects cover ${covered} of ${total} neighbor petitions.`);
  });
});
