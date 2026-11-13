/**
 * analyze-photo contract (SPEC §12.1, extended for §7.8): the system prompt, the cached
 * request-type block, the output JSON schema, and the validator. Shared by server and tests;
 * contains no secrets.
 */
import { z } from "zod";
import { CHICAGO_REQUEST_TYPES } from "./request-types";

export const INTAKE_CATEGORIES = [
  "pothole",
  "streetlight",
  "trash",
  "rodents",
  "graffiti",
  "sidewalk",
  "tree",
  "ice",
  "snow",
  "flooding",
  "other",
] as const;

export const INTAKE_SYSTEM = `You classify photos of urban infrastructure problems in Chicago for a 311 service request.
Rules:
- Choose sr_type only from the City request types listed below, exactly as written.
- department: the City department that handles that sr_type (for example CDOT, Streets and Sanitation, Water Management, Forestry).
- severity is an integer 1-5: 1 = cosmetic, 3 = needs a repair soon, 5 = immediate danger to people.
- hazard_to: who is most at risk: "pedestrians", "bikes", or "cars". Pick pedestrians when the problem is on a sidewalk, crosswalk, curb ramp, or near a school or bus stop; bikes when it is in a curb or bike lane.
- Estimate size only if something in the photo gives scale (curb, car, shoe); otherwise use null.
- Keep every reason under 10 words. Plain language, no jargon.
- title: under 8 words, sentence case. crew_note: under 25 words, what the crew needs to know.
- confidence: 0 to 1. Set is_city_issue to false for private property or anything that is not a City 311 problem.
- Return only JSON matching the schema.`;

/** Cached block: the request-type list is stable, so it sits behind the cache breakpoint. */
export const REQUEST_TYPES_BLOCK = `City of Chicago 311 request types (sr_type), one per line:\n${CHICAGO_REQUEST_TYPES.join("\n")}`;

const nullableNumber = { anyOf: [{ type: "number" }, { type: "null" }] };

export const INTAKE_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: [
    "category",
    "sr_type",
    "department",
    "severity",
    "severity_reason",
    "hazard_to",
    "size",
    "reasons",
    "title",
    "crew_note",
    "confidence",
    "is_city_issue",
  ],
  properties: {
    category: { type: "string", enum: [...INTAKE_CATEGORIES] },
    sr_type: { type: "string" },
    department: { type: "string" },
    severity: { type: "integer", enum: [1, 2, 3, 4, 5] },
    severity_reason: { type: "string" },
    hazard_to: { type: "string", enum: ["cars", "bikes", "pedestrians"] },
    size: {
      type: "object",
      additionalProperties: false,
      required: ["width_in", "depth_in"],
      properties: { width_in: nullableNumber, depth_in: nullableNumber },
    },
    reasons: {
      type: "object",
      additionalProperties: false,
      required: ["category", "size"],
      properties: { category: { type: "string" }, size: { anyOf: [{ type: "string" }, { type: "null" }] } },
    },
    title: { type: "string" },
    crew_note: { type: "string" },
    confidence: { type: "number" },
    is_city_issue: { type: "boolean" },
  },
};

export const IntakeResultSchema = z.object({
  category: z.enum(INTAKE_CATEGORIES),
  sr_type: z.string().min(1),
  department: z.string().min(1),
  severity: z.number().int().min(1).max(5),
  severity_reason: z.string(),
  hazard_to: z.enum(["cars", "bikes", "pedestrians"]),
  size: z.object({ width_in: z.number().nullable(), depth_in: z.number().nullable() }),
  reasons: z.object({ category: z.string(), size: z.string().nullable() }),
  title: z.string(),
  crew_note: z.string(),
  confidence: z.number().min(0).max(1),
  is_city_issue: z.boolean(),
});
export type IntakeResult = z.infer<typeof IntakeResultSchema>;

export const AnalyzePhotoInputSchema = z.object({
  image_base64: z.string().min(16),
  media_type: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
  lat: z.number(),
  lng: z.number(),
  city_id: z.string().default("chicago"),
  /** Tile the resident tapped, if any: picks the cached fallback. */
  hint_category: z.enum(INTAKE_CATEGORIES).optional(),
  /** Report row this intake belongs to, for the ai_calls log. */
  report_id: z.string().optional(),
});
export type AnalyzePhotoInput = z.input<typeof AnalyzePhotoInputSchema>;

/** Reject sr_types the model invented: must be on the City list. */
export function isKnownSrType(srType: string) {
  return CHICAGO_REQUEST_TYPES.includes(srType);
}
