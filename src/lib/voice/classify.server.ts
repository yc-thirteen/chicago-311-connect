/**
 * Voice text → category + urgency (server only). One AI call through the Lovable AI gateway,
 * logged to ai_calls as "voice-report". Any failure falls back to the keyword classifier.
 */
import { z } from "zod";
import { callClaude, parseJsonText } from "@/lib/ai/anthropic.server";
import type { AiCallInfo, AiFunctionName } from "@/lib/ai/models";
import { VOICE_CATEGORIES, fallbackClassify, type VoiceClassification } from "./rules";
import { VOICE_FN, VOICE_MODEL } from "./models";

const SYSTEM = `You turn a short spoken report from a Chicago resident or driver into a 311 report.
Pick the single best category from the allowed list. Rate urgency from 0 to 1: how likely it is to hurt
someone or damage a vehicle soon (0.2 cosmetic, 0.5 normal, 0.8 dangerous, 1 emergency).
Write a title of at most 6 words and a crew note of at most 25 words, plain language, no names.
If the text is not about a street problem, still pick the closest category and set urgency to 0.2.
Return only JSON matching the schema.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["category", "urgency", "title", "crew_note"],
  properties: {
    category: { type: "string", enum: VOICE_CATEGORIES },
    urgency: { type: "number" },
    title: { type: "string" },
    crew_note: { type: "string" },
  },
} as const;

const Result = z.object({
  category: z.enum(VOICE_CATEGORIES as [string, ...string[]]),
  urgency: z.number().min(0).max(1),
  title: z.string().min(1).max(80),
  crew_note: z.string().max(400),
});

export type ClassifyOutcome = VoiceClassification & { source: "ai" | "fallback"; call: AiCallInfo | null };

export async function classifyVoice(text: string, reportId: string | null = null): Promise<ClassifyOutcome> {
  const res = await callClaude({
    // "voice-report" isn't in AiFunctionName yet (src/lib/ai/models.ts is another agent's file).
    fn: VOICE_FN as AiFunctionName,
    reportId,
    model: VOICE_MODEL,
    maxTokens: 300,
    schema: SCHEMA,
    system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
    content: [{ type: "text", text: `Spoken report: "${text.replace(/"/g, "'")}"` }],
  });
  if (res.ok) {
    const parsed = Result.safeParse(parseJsonText(res.text));
    if (parsed.success) {
      const d = parsed.data;
      return {
        category: d.category as VoiceClassification["category"],
        urgency: Math.round(d.urgency * 100) / 100,
        title: d.title.split(/\s+/).slice(0, 6).join(" "),
        crew_note: d.crew_note.split(/\s+/).slice(0, 25).join(" "),
        source: "ai",
        call: res.call,
      };
    }
  }
  return { ...fallbackClassify(text), source: "fallback", call: res.call };
}
