/**
 * AI model choices (SPEC §7.8, §12). Model ids are Lovable AI gateway slugs (2026-11): the gateway
 * prefixes Anthropic model ids with "anthropic/" (verified live for claude-haiku-4-5). Lovable's
 * docs list Claude Fable 5.1, Opus 5.5, Opus 5, Sonnet 5 and Haiku 4.5 for TanStack Start apps.
 */
export const INTAKE_MODEL = "anthropic/claude-haiku-4-5";
export const BRIEF_MODEL = "anthropic/claude-haiku-4-5";
/**
 * Draft work orders (treatment + quantities from up to 6 photos and the block's notes). Sonnet 5 is
 * the Sonnet the gateway offers; the slug follows the verified "anthropic/<model id>" pattern but
 * has not been called live from this repo yet.
 */
export const DRAFT_MODEL = "anthropic/claude-sonnet-5";
/**
 * Jev 1.13 (TypeSafe "System One" model) on the Lovable AI gateway's `systemone` surface, called
 * through @lovable.dev/ai-gateway's querySystemOne (src/lib/ai/jev.server.ts). It answers typed
 * questions (score / choice / noul) about structured facts and returns probabilities, not prose.
 * Slug from the generated catalog in src/generated/ai-gateway/models.d.ts.
 */
export const JEV_MODEL = "typesafe/jev-1.13" as const;
/** The safety score ("Jev"): one Jev score question per new report. */
export const SAFETY_MODEL = JEV_MODEL;
/** "Still broken" photo check: compares the neighbor's photo with the original (vision). */
export const VERIFY_MODEL = "anthropic/claude-sonnet-5";
export const INTAKE_RETRY_MODEL = DRAFT_MODEL;
export const INTAKE_MIN_CONFIDENCE = 0.6;
export const DUPLICATE_MODEL = JEV_MODEL;

/** Every AI call has an 8-second budget, then a cached fallback (CLAUDE.md). */
export const AI_TIMEOUT_MS = 8_000;
/**
 * Draft work orders are precomputed (first console load, or when a block's reports change), never
 * on a click, so they get a longer budget. Clicking a block always reads the saved draft.
 */
export const DRAFT_TIMEOUT_MS = AI_TIMEOUT_MS;

/**
 * City Report yearly summary (Government Console → City Report). Same Sonnet as the drafts; written
 * once per year on a staff click, saved, and reused, so it shares the drafts' 30 s budget.
 */
export const CITY_REPORT_MODEL = DRAFT_MODEL;

export type AiFunctionName =
  | "duplicate-check"
  | "analyze-photo"
  | "priority-brief"
  | "draft-work-order"
  | "safety-score"
  | "verify-photo"
  | "city-report"
  | "voice-report";

/** What a server function reports back about the AI call it made (null = no AI call). */
export type AiCallInfo = {
  fn: AiFunctionName;
  model: string;
  ms: number;
  ok: boolean;
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens: number;
  cache_creation_input_tokens: number;
};

/** Every AI-derived value the UI shows says where it came from, so the AiChip is only on real AI output. */
export type AiSource = "ai" | "fallback";
