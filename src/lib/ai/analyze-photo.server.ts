/**
 * analyze-photo (SPEC §12.1 + §7.8). The ONLY place AI reads a resident photo: once, at intake.
 * A +1 on an existing report never comes here. Falls back to the cached result for the tile the
 * resident tapped (src/lib/report-categories.ts) on timeout, refusal, or invalid output.
 */
import { REPORT_CATEGORIES } from "@/lib/report-categories";
import { DEFAULT_PRIORITY_BY_CATEGORY } from "@/lib/priority-seed";
import type { Category } from "@/lib/demo-content";
import { callClaude, parseJsonText } from "./anthropic.server";
import { INTAKE_MODEL, INTAKE_RETRY_MODEL, INTAKE_MIN_CONFIDENCE, AI_TIMEOUT_MS, type AiCallInfo } from "./models";
import {
  INTAKE_JSON_SCHEMA,
  INTAKE_SYSTEM,
  IntakeResultSchema,
  REQUEST_TYPES_BLOCK,
  isKnownSrType,
  type AnalyzePhotoInput,
  type IntakeResult,
} from "./intake";

export type AnalyzePhotoResponse = {
  result: IntakeResult;
  source: "ai" | "cached_fallback";
  fallback_reason: string | null;
  /** The AI call this intake made (null if none was attempted, e.g. no API key). */
  call: AiCallInfo | null;
};

const URGENCY_TO_SEVERITY: Record<string, number> = { Low: 2, Medium: 3, High: 4 };

export function cachedIntake(category: Category | "other" | undefined): IntakeResult {
  const cat = REPORT_CATEGORIES.find((c) => c.key === category) ?? REPORT_CATEGORIES[0]!;
  const field = (key: string) => cat.fields.find((f) => f.key === key);
  const defaults = DEFAULT_PRIORITY_BY_CATEGORY[cat.key];
  return {
    category: cat.key,
    sr_type: field("sr_type")?.value ?? defaults?.srType ?? "Pothole in Street Complaint",
    department: field("department")?.value ?? "CDOT",
    severity: URGENCY_TO_SEVERITY[field("urgency")?.value ?? ""] ?? defaults?.severity ?? 3,
    severity_reason: field("urgency")?.reason ?? "",
    hazard_to: defaults?.hazardTo ?? "cars",
    size: { width_in: null, depth_in: null },
    reasons: { category: field("problem")?.reason ?? "", size: field("size")?.reason ?? null },
    title: cat.title,
    crew_note: "",
    confidence: 0.5,
    is_city_issue: true,
  };
}

export async function runAnalyzePhoto(input: AnalyzePhotoInput): Promise<AnalyzePhotoResponse> {
  const fallback = (reason: string, call: AiCallInfo | null): AnalyzePhotoResponse => ({
    result: cachedIntake(input.hint_category),
    source: "cached_fallback",
    fallback_reason: reason,
    call,
  });

  const request = {
    fn: "analyze-photo" as const,
    reportId: input.report_id ?? null,
    model: INTAKE_MODEL,
    maxTokens: 2048,
    schema: INTAKE_JSON_SCHEMA,
    // Prompt caching: the instructions and the 101-type City list are identical on every call and
    // sit before the breakpoint; only the photo and coordinates (in messages) change.
    system: [
      { type: "text", text: INTAKE_SYSTEM },
      { type: "text", text: REQUEST_TYPES_BLOCK, cache_control: { type: "ephemeral" } },
    ],
    content: [
      { type: "image", source: { type: "base64", media_type: input.media_type, data: input.image_base64 } },
      { type: "text", text: `Photo taken at lat ${input.lat.toFixed(5)}, lng ${input.lng.toFixed(5)} in ${input.city_id ?? "chicago"}.` },
    ],
  } satisfies Parameters<typeof callClaude>[0];
  const started = Date.now();
  let res = await callClaude(request);
  if (!res.ok) return fallback(res.error, res.call);

  let parsed = IntakeResultSchema.safeParse(parseJsonText(res.text));
  if (parsed.success && parsed.data.confidence < INTAKE_MIN_CONFIDENCE) {
    const remaining = AI_TIMEOUT_MS - (Date.now() - started);
    if (remaining <= 0) return fallback("timeout", res.call);
    res = await callClaude({ ...request, model: INTAKE_RETRY_MODEL, timeoutMs: remaining });
    if (!res.ok) return fallback(res.error, res.call);
    parsed = IntakeResultSchema.safeParse(parseJsonText(res.text));
  }
  if (!parsed.success) return fallback("invalid_json", res.call);
  if (!isKnownSrType(parsed.data.sr_type)) return fallback("unknown_sr_type", res.call);
  return { result: parsed.data, source: "ai", fallback_reason: null, call: res.call };
}
