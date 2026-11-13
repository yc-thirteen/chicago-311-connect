import { describe, expect, it } from "vitest";
import { BLOCKS } from "./blocks";
import { HYDE_PARK_MARKERS } from "./demo-content";
import { DEFAULT_WEIGHTS, URGENT_SCORE, type PriorityInput } from "./priority";
import { priorityInputsFor } from "./priority-seed";
import { formatCostRange } from "./prediction";
import { generateRepairHistory } from "./repair-history-seed";
import { autoSelectIds, blockIdOf, buildQueue, placesNearBlock, predictionInputFor, projectUrgencyInput, selectionSummary, TYPE_COLOR, whySentences } from "./priority-queue";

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
