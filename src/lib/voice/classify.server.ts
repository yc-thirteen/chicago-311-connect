/**
 * Voice text → category + urgency (server only). One Jev call (src/lib/ai/jev.server.ts) with
 * three questions over the spoken text, logged to ai_calls as "voice-report":
 *   category        choice over VOICE_CATEGORIES
 *   urgency         score over 4 ordered levels → 0.2 / 0.5 / 0.8 / 1 (probability-weighted)
 *   street_problem  noul: is this about a street problem at all? (if not, urgency is capped at 0.2)
 * The title is the category's spoken label and the crew note is the (scrubbed) transcript, both in
 * code, as is the spoken confirmation (rules.ts). Any failure (no key, 8 s timeout, gateway error,
 * invalid answer) falls back to the keyword classifier in rules.ts.
 */
import type { AiCallInfo } from "@/lib/ai/models";
import {
  callJev,
  readChoice,
  readNoul,
  readScoreAs,
  scrubPersonal,
  type JevQuestion,
} from "@/lib/ai/jev.server";
import type { Category } from "@/lib/demo-content";
import {
  SPOKEN_LABEL,
  VOICE_CATEGORIES,
  fallbackClassify,
  type VoiceClassification,
} from "./rules";
import { VOICE_AI_TIMEOUT_MS, VOICE_FN } from "./models";

/** What each category means, for the choice question (keys = VOICE_CATEGORIES). */
const CATEGORY_CRITERIA: Record<Category, string> = {
  pothole: "A hole, crack, or broken pavement in the road (also a generic road hazard)",
  streetlight: "A street light or alley light that is out, flickering, or damaged",
  trash: "Dumped trash, furniture, tires, or debris left on the street or alley",
  rodents: "Rats, mice, or other rodents",
  graffiti: "Graffiti or spray paint on a wall, sign, or other surface",
  sidewalk: "A broken, uneven, or raised sidewalk or curb",
  tree: "A fallen tree, branch, or limb",
  ice: "Ice or black ice on a road, bridge, or sidewalk",
  snow: "Snow that was not plowed or cleared",
  flooding: "Flooding or standing water on the street",
};

export const URGENCY_CRITERIA = [
  "Cosmetic: no one is at risk",
  "Normal repair: could get worse, no one is at risk yet",
  "Dangerous: could hurt someone or damage a vehicle soon",
  "Emergency: immediate danger to people",
];
/** The value each urgency level maps to (same scale the old classifier and fallback use). */
export const URGENCY_VALUES = [0.2, 0.5, 0.8, 1];

export const VOICE_QUESTIONS = {
  category: {
    type: "choice",
    instructions:
      "Which kind of City of Chicago 311 street problem is the resident or driver reporting? Pick the closest one.",
    criteria: Object.fromEntries(VOICE_CATEGORIES.map((c) => [c, CATEGORY_CRITERIA[c]])),
  },
  urgency: {
    type: "score",
    instructions: "How likely is this problem to hurt someone or damage a vehicle soon?",
    criteria: URGENCY_CRITERIA,
  },
  street_problem: {
    type: "noul",
    instructions: "This is a report about a problem on a street, alley, or sidewalk.",
    criteria: {
      true: "It describes a street, alley, or sidewalk problem",
      false: "It is about something else or is not a report",
    },
  },
} satisfies Record<string, JevQuestion>;

export type ClassifyOutcome = VoiceClassification & {
  source: "ai" | "fallback";
  call: AiCallInfo | null;
};

export async function classifyVoice(
  text: string,
  reportId: string | null = null,
): Promise<ClassifyOutcome> {
  const spoken = scrubPersonal(text, 500);
  const res = await callJev({
    fn: VOICE_FN,
    reportId,
    questions: VOICE_QUESTIONS,
    state: { spoken_report: spoken },
    timeoutMs: VOICE_AI_TIMEOUT_MS,
    parse: (answers) => {
      const category = readChoice(answers, "category", VOICE_CATEGORIES);
      const urgency = readScoreAs(answers, "urgency", URGENCY_CRITERIA, URGENCY_VALUES);
      if (!category || urgency == null) return null;
      // Optional: a missing/invalid noul doesn't discard a good category + urgency.
      const street = readNoul(answers, "street_problem");
      return {
        category: category.choice,
        urgency: street != null && street < 0.5 ? Math.min(urgency, 0.2) : urgency,
      };
    },
  });
  if (res.ok) {
    const { category, urgency } = res.value;
    return {
      category,
      urgency: Math.round(urgency * 100) / 100,
      title: SPOKEN_LABEL[category],
      crew_note: spoken.slice(0, 160),
      source: "ai",
      call: res.call,
    };
  }
  return { ...fallbackClassify(text), source: "fallback", call: res.call };
}
