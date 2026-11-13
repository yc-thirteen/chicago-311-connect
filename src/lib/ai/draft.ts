/**
 * draft-work-order contract (SPEC §7.3b, §12.5). The model picks the treatment and quantities for
 * one block from up to 6 resident photos and the block's report notes. Prices are NEVER set by the
 * model: priceDraft() multiplies quantities by the unit_costs table, adds 10% contingency and the
 * calibration factor (src/lib/blocks.ts estimate()). Shared by server and tests; no secrets.
 * Street work only (AI_DRAFT_TREATMENTS, AI_UNIT_KEYS): streetlight, tree and sidewalk projects
 * are never sent to the model; their work order shows the code estimate.
 */
import { z } from "zod";
import {
  AI_DRAFT_TREATMENTS,
  AI_UNIT_KEYS,
  TREATMENT_LABEL,
  UNIT_COSTS,
  estimate,
  type Block,
  type Estimate,
  type Treatment,
  type UnitCostTable,
  type UnitKey,
} from "@/lib/blocks";

export const DraftInputSchema = z.object({
  block_id: z.string().min(1).max(64),
});
export type DraftInput = z.input<typeof DraftInputSchema>;

export const DRAFT_SYSTEM = `You draft repair work orders for the City of Chicago's street repair program.
You get up to 6 resident photos of one city block and the block's report notes.
Pick the treatment that fixes the problem for at least a few seasons, and the quantities for each item in the unit list.
Rules:
- treatment: "resurface" (mill and overlay the block), "patch" (pothole patching only), or "ramps" (replace corner curb ramps).
- quantities: whole numbers for every item in the unit list; use 0 for items the treatment doesn't need.
  overlay is square yards of street surface (a full Chicago residential block is about 1,600 to 2,400 sq yd);
  markings is 1 if the block needs new pavement markings after the work, else 0;
  ada is the number of corner curb ramps to replace (0 to 4);
  patch is 1 if potholes are patched as a stopgap, else 0.
- Never output prices or dollar amounts. The City prices the work from its own unit cost table.
- rationale: exactly 3 lines, each under 10 words, plain language, from what the photos and notes show.
- alternative: the cheaper option the City could pick instead (usually "patch"), with its quantities and a note under 10 words on the tradeoff.
- days_on_site: whole days a crew needs on the block.
- Use only what the photos and notes show. Do not invent counts or dates.
Return only JSON matching the schema.`;

/** Cached block: the unit list is identical on every call, so it sits behind the cache breakpoint. */
export const UNIT_LIST_BLOCK = `Unit list (item key: description, unit):\n${AI_UNIT_KEYS.map(
  (k) => `${k}: ${UNIT_COSTS[k].label}, per ${UNIT_COSTS[k].unit}`,
).join("\n")}`;

const quantitySchema = {
  type: "object",
  additionalProperties: false,
  required: [...AI_UNIT_KEYS],
  properties: Object.fromEntries(AI_UNIT_KEYS.map((k) => [k, { type: "integer" }])),
};

export const DRAFT_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["treatment", "quantities", "rationale", "alternative", "days_on_site"],
  properties: {
    treatment: { type: "string", enum: [...AI_DRAFT_TREATMENTS] },
    quantities: quantitySchema,
    rationale: { type: "array", items: { type: "string" } },
    alternative: {
      type: "object",
      additionalProperties: false,
      required: ["treatment", "quantities", "note"],
      properties: {
        treatment: { type: "string", enum: [...AI_DRAFT_TREATMENTS] },
        quantities: quantitySchema,
        note: { type: "string" },
      },
    },
    days_on_site: { type: "integer" },
  },
};

// Bounds keep a confused answer from producing an absurd estimate (it falls back instead).
const quantities = z.object({
  overlay: z.number().int().min(0).max(20_000),
  markings: z.number().int().min(0).max(4),
  ada: z.number().int().min(0).max(8),
  patch: z.number().int().min(0).max(4),
});

export const DraftAiSchema = z.object({
  treatment: z.enum(["resurface", "patch", "ramps"]),
  quantities,
  rationale: z.array(z.string().min(2).max(120)).min(1).max(6),
  alternative: z.object({
    treatment: z.enum(["resurface", "patch", "ramps"]),
    quantities,
    note: z.string().max(160),
  }),
  days_on_site: z.number().int().min(1).max(60),
});
export type DraftAi = z.infer<typeof DraftAiSchema>;

/** Keep only the items the treatment uses (quantity > 0), so line items read cleanly. */
export function usedQuantities(q: Partial<Record<UnitKey, number>>): Partial<Record<UnitKey, number>> {
  return Object.fromEntries(AI_UNIT_KEYS.filter((k) => (q[k] ?? 0) > 0).map((k) => [k, q[k]])) as Partial<Record<UnitKey, number>>;
}

export type PricedDraft = {
  treatment: Treatment;
  treatmentLabel: string;
  quantities: Partial<Record<UnitKey, number>>;
  estimate: Estimate;
  rationale: string[];
  alternative: {
    treatment: Treatment;
    label: string;
    quantities: Partial<Record<UnitKey, number>>;
    note: string;
    cost: number;
  };
  daysOnSite: number;
};

/** Price the AI's quantities in code (unit costs + 10% contingency + calibration). */
export function priceDraft(ai: DraftAi, unitCosts?: UnitCostTable | undefined): PricedDraft {
  const q = usedQuantities(ai.quantities);
  const altQ = usedQuantities(ai.alternative.quantities);
  return {
    treatment: ai.treatment,
    treatmentLabel: TREATMENT_LABEL[ai.treatment],
    quantities: q,
    estimate: estimate(ai.treatment, q, unitCosts),
    rationale: ai.rationale.slice(0, 3).map((r) => r.trim()),
    alternative: {
      treatment: ai.alternative.treatment,
      label: TREATMENT_LABEL[ai.alternative.treatment],
      quantities: altQ,
      note: ai.alternative.note.trim(),
      cost: estimate(ai.alternative.treatment, altQ, unitCosts).total,
    },
    daysOnSite: ai.days_on_site,
  };
}

export type BlockReportNote = {
  title: string | null;
  crew_note: string | null;
  category: string;
  status: string;
  neighbors: number;
};

/** The text the model reads about a block: counts (Simulated City data) plus each open report. */
export function blockNotes(block: Block, reports: BlockReportNote[]): string {
  const counts = Object.entries(block.reports)
    .map(([c, n]) => `${c}: ${n}`)
    .join(", ");
  const lines = reports
    .slice(0, 20)
    .map(
      (r, i) =>
        `${i + 1}. ${r.category}, ${r.status}${r.title ? `, "${r.title}"` : ""}${r.crew_note ? `, crew note: ${r.crew_note}` : ""}${r.neighbors > 1 ? `, ${r.neighbors} neighbors` : ""}`,
    );
  return [
    `Block: ${block.name}, Chicago (Hyde Park).`,
    `Open reports by type in the last 120 days: ${counts || "none"}.`,
    `Average wait: ${block.avgDaysWaiting} days. Resident photos: ${block.residentPhotos}. City reports: ${block.cityReports}.`,
    lines.length ? `Open reports on this block:\n${lines.join("\n")}` : "No individual report notes.",
  ].join("\n");
}
