/**
 * Voice report model choice (SPEC §5). Short text classification, so it runs on the Haiku tier
 * through the Lovable AI gateway (same transport as src/lib/ai).
 */
// User asked for "Jev" — confirm the model slug. Until then: the gateway's Haiku-tier model.
export const VOICE_MODEL = "anthropic/claude-haiku-4-5";
/** Function name written to ai_calls for every voice classification attempt. */
export const VOICE_FN = "voice-report";
/** Same 8 s budget as every AI call (CLAUDE.md); after that the keyword classifier answers. */
export const VOICE_AI_TIMEOUT_MS = 8_000;
/** SPEC §5.3: drivers report from a moving point, so dedupe uses a wider radius. */
export const VOICE_DEDUPE_RADIUS_M = 150;
