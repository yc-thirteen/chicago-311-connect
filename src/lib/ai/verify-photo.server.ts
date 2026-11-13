/**
 * verify-photo (server only). Saves the neighbor's verification (the public can insert but never
 * read verifications, so the result comes back from here) and asks a vision model whether the
 * original problem is still visible. One AI check per device per report every 10 minutes; repeats
 * return the saved answer. The vote is recorded even when the AI check fails.
 */
import { HYDE_PARK_MARKERS, PHOTOS } from "@/lib/demo-content";
import { PUBLISHED_URL } from "@/lib/config";
import { callClaude, parseJsonText, type ImageBlock } from "./anthropic.server";
import { adminTable, isUuid } from "./db.server";
import { imageBlockFromUrl } from "./images.server";
import { VERIFY_MODEL, type AiCallInfo } from "./models";
import {
  VERIFY_JSON_SCHEMA,
  VERIFY_RADIUS_M,
  VERIFY_SYSTEM,
  VerifyOutputSchema,
  distanceM,
  type VerifyAi,
  type VerifyInput,
} from "./verify";

export type VerifyResponse = {
  accepted: boolean;
  /** Why the vote wasn't recorded (too_far, not_found). */
  rejected_reason: string | null;
  distance_m: number | null;
  verdict: "fixed" | "still_broken";
  ai: VerifyAi | null;
  ai_fallback_reason: string | null;
  call: AiCallInfo | null;
};

type ReportRow = { id: string; demo_key: string | null; lat: number; lng: number; photo_url: string | null; category: string };
type VerificationRow = { id: string; ai_still_visible: boolean | null; ai_confidence: number | null; ai_label: string | null };

const REPEAT_WINDOW_MS = 10 * 60_000;
// The photo itself isn't uploaded to storage in the demo (no bucket); the vote and AI result are kept.
const PHOTO_NOT_STORED = "device-photo:not-stored-in-demo";

function originalPhotoSrc(r: ReportRow): string | null {
  if (r.photo_url && /^https?:\/\//.test(r.photo_url)) return r.photo_url;
  const m = HYDE_PARK_MARKERS.find((x) => x.id === r.demo_key);
  return m?.photo ? PHOTOS[m.photo].src : null;
}

export async function runVerifyPhoto(input: VerifyInput, ctx: { origins: string[] }): Promise<VerifyResponse> {
  const base: VerifyResponse = {
    accepted: false,
    rejected_reason: null,
    distance_m: null,
    verdict: input.verdict,
    ai: null,
    ai_fallback_reason: null,
    call: null,
  };
  const reports = await adminTable("reports");
  const verifications = await adminTable("verifications");
  if (!reports || !verifications) return { ...base, rejected_reason: "no_database" };

  const { data: report } = await reports
    .select<ReportRow[]>("id,demo_key,lat,lng,photo_url,category")
    .eq(isUuid(input.report_id) ? "id" : "demo_key", input.report_id)
    .maybeSingle();
  if (!report) return { ...base, rejected_reason: "not_found" };

  if (input.lat != null && input.lng != null) {
    const d = Math.round(distanceM({ lat: input.lat, lng: input.lng }, report));
    if (d > VERIFY_RADIUS_M) return { ...base, rejected_reason: "too_far", distance_m: d };
    base.distance_m = d;
  }

  // Same device, same report, within 10 minutes: reuse the saved check, make no new AI call.
  const { data: recent } = await verifications
    .select<VerificationRow[]>("id,ai_still_visible,ai_confidence,ai_label")
    .eq("report_id", report.id)
    .eq("device_id", input.device_id)
    .gte("created_at", new Date(Date.now() - REPEAT_WINDOW_MS).toISOString())
    .order("created_at", { ascending: false })
    .limit(1);
  const last = recent?.[0];
  if (last) {
    const ai: VerifyAi | null =
      last.ai_label != null && last.ai_still_visible != null
        ? { still_visible: last.ai_still_visible, confidence: Number(last.ai_confidence ?? 0), label: last.ai_label, source: "ai" }
        : null;
    return { ...base, accepted: true, ai, ai_fallback_reason: ai ? null : "repeat" };
  }

  const original = originalPhotoSrc(report);
  const originalBlock: ImageBlock | null = original
    ? await imageBlockFromUrl(original, [...ctx.origins, PUBLISHED_URL])
    : null;

  let ai: VerifyAi | null = null;
  let aiFallback: string | null = null;
  let call: AiCallInfo | null = null;
  if (!originalBlock) {
    aiFallback = "no_original_photo";
  } else {
    const res = await callClaude({
      fn: "verify-photo",
      reportId: report.demo_key ?? report.id,
      model: VERIFY_MODEL,
      maxTokens: 512,
      schema: VERIFY_JSON_SCHEMA,
      system: [{ type: "text", text: VERIFY_SYSTEM, cache_control: { type: "ephemeral" } }],
      content: [
        originalBlock,
        { type: "image", source: { type: "base64", media_type: input.media_type, data: input.image_base64 } },
        { type: "text", text: `Problem type: ${report.category}. The neighbor voted: ${input.verdict === "fixed" ? "it's fixed" : "still broken"}.` },
      ],
    });
    call = res.call;
    if (!res.ok) aiFallback = res.error;
    else {
      const parsed = VerifyOutputSchema.safeParse(parseJsonText(res.text));
      if (parsed.success) ai = { ...parsed.data, label: parsed.data.label.trim().toLowerCase(), source: "ai" };
      else aiFallback = "invalid_json";
    }
  }

  await verifications.insert({
    report_id: report.id,
    verdict: input.verdict,
    photo_url: PHOTO_NOT_STORED,
    lat: input.lat,
    lng: input.lng,
    device_id: input.device_id,
    ai_still_visible: ai?.still_visible ?? null,
    ai_confidence: ai?.confidence ?? null,
    ai_label: ai?.label ?? null,
    ai_model: ai ? VERIFY_MODEL : null,
    ai_checked_at: ai ? new Date().toISOString() : null,
  });
  return { ...base, accepted: true, ai, ai_fallback_reason: aiFallback, call };
}
