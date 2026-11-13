/**
 * AI model choices (SPEC §7.8, §12). Intake and briefs are short, structured, high-volume calls,
 * so they run on the Haiku tier. Model ids are Lovable AI gateway slugs (2026-11).
 */
export const INTAKE_MODEL = "anthropic/claude-haiku-4-5";
export const BRIEF_MODEL = "anthropic/claude-haiku-4-5";
/** Every AI call has an 8-second budget, then a cached fallback (CLAUDE.md). */
export const AI_TIMEOUT_MS = 8_000;

export type AiFunctionName = "analyze-photo" | "priority-brief";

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
