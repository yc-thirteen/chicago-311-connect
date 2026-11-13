/**
 * Voice report model choice (SPEC §5). Category + urgency come from Jev (the same TypeSafe System
 * One model as the safety score), called through the Lovable AI gateway SDK in
 * src/lib/ai/jev.server.ts. The title and the spoken confirmation stay code-generated.
 */
import { JEV_MODEL } from "@/lib/ai/models";

export const VOICE_MODEL = JEV_MODEL;
/** Function name written to ai_calls for every voice classification attempt. */
export const VOICE_FN = "voice-report" as const;
/** Same 8 s budget as every AI call (CLAUDE.md); after that the keyword classifier answers. */
export const VOICE_AI_TIMEOUT_MS = 8_000;
/** SPEC §5.3: drivers report from a moving point, so dedupe uses a wider radius. */
export const VOICE_DEDUPE_RADIUS_M = 150;
