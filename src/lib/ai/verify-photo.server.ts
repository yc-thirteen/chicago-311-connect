/**
 * verify-photo (server only). Saves the neighbor's verification (the public can insert but never
 * read verifications, so the result comes back from here) and asks a vision model whether the
 * original problem is still visible. One AI check per device per report every 10 minutes; repeats
 * return the saved answer. The vote is recorded even when the AI check fails.
 *
 * Three kinds of vote (input.photo):
 *   device  the neighbor's own photo: distance re-checked (75 m), one AI call
 *   demo    "Use demo photo": no distance check (demo only), one AI call, cached answer on failure
 *   none    "Confirm without photo": no AI call; saved with photo_url null once
 *           docs/sql/008_verify_no_photo.sql is applied. Before that the insert fails (photo_url is
 *           NOT NULL) and, with DB_FEATURES.verifyWithoutPhoto = "auto", the vote is accepted with
 *           stored: false so the browser counts it on the device instead.
 */
import { HYDE_PARK_MARKERS, PHOTOS } from "@/lib/demo-content";
import { DB_FEATURES, PUBLISHED_URL } from "@/lib/config";
import { callClaude, parseJsonText, type ImageBlock } from "./anthropic.server";
import { adminTable, isUuid } from "./db.server";
import { imageBlockFromUrl } from "./images.server";
import { VERIFY_MODEL, type AiCallInfo } from "./models";
import {
  VERIFY_JSON_SCHEMA,
  VERIFY_RADIUS_M,
  VERIFY_SYSTEM,
  VerifyOutputSchema,
  demoVerifyFallback,
  distanceM,
  type VerifyAi,
  type VerifyInput,
} from "./verify";

export type VerifyResponse = {
  accepted: boolean;
  /** Why the vote wasn't recorded (too_far, not_found, no_database, db_error). */
  rejected_reason: string | null;
  distance_m: number | null;
  verdict: "fixed" | "still_broken";
  /** false when the vote was accepted but not saved in the database (count it on the device). */
  stored: boolean;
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

export async function runVerifyPhoto(rawInput: VerifyInput, ctx: { origins: string[] }): Promise<VerifyResponse> {
  const input = { ...rawInput, photo: rawInput.photo ?? "device" };
  const base: VerifyResponse = {
    accepted: false,
    rejected_reason: null,
    distance_m: null,
    verdict: input.verdict,
    stored: false,
    ai: null,
    ai_fallback_reason: null,
    call: null,
  };
  const noPhoto = input.photo === "none";
  const mode = DB_FEATURES.verifyWithoutPhoto;
  // "mock": no-photo votes never touch the database.
  if (noPhoto && mode === "mock") return { ...base, accepted: true, ai_fallback_reason: "no_photo" };

  const reports = await adminTable("reports");
  const verifications = await adminTable("verifications");
  if (!reports || !verifications) return { ...base, rejected_reason: "no_database" };

  const { data: report } = await reports
    .select<ReportRow[]>("id,demo_key,lat,lng,photo_url,category")
    .eq(isUuid(input.report_id) ? "id" : "demo_key", input.report_id)
    .maybeSingle();
  if (!report) return { ...base, rejected_reason: "not_found" };

  // Only a camera photo proves where the neighbor stood; the demo photo skips the check.
  if (input.photo === "device" && input.lat != null && input.lng != null) {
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
      !noPhoto && last.ai_label != null && last.ai_still_visible != null
        ? { still_visible: last.ai_still_visible, confidence: Number(last.ai_confidence ?? 0), label: last.ai_label, source: "ai" }
        : null;
    return { ...base, accepted: true, stored: true, ai, ai_fallback_reason: ai ? null : noPhoto ? "no_photo" : "repeat" };
  }

  let ai: VerifyAi | null = null;
  let aiFallback: string | null = null;
  let call: AiCallInfo | null = null;
  const neighborBlock: ImageBlock | null =
    input.photo === "device" && input.image_base64 && input.media_type
      ? { type: "image", source: { type: "base64", media_type: input.media_type, data: input.image_base64 } }
      : input.photo === "demo" && input.demo_photo
        ? await imageBlockFromUrl(PHOTOS[input.demo_photo].src, [...ctx.origins, PUBLISHED_URL])
        : null;

  if (noPhoto) {
    aiFallback = "no_photo"; // "Confirm without photo": no AI call
  } else if (input.photo === "demo" && input.demo_photo) {
    const cached = demoVerifyFallback(input.demo_photo, report.category);
    if (cached) ai = { ...cached, source: "cached" };
    aiFallback = "demo_saved";
  } else {
    const original = originalPhotoSrc(report);
    const originalBlock: ImageBlock | null = original
      ? await imageBlockFromUrl(original, [...ctx.origins, PUBLISHED_URL])
      : null;
    if (!originalBlock) {
      aiFallback = "no_original_photo";
    } else if (!neighborBlock) {
      aiFallback = "no_neighbor_photo";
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
          neighborBlock,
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
    // The demo photo has a known answer: use it when the live check couldn't run, so the stage demo never hangs.
    if (!ai && input.photo === "demo" && input.demo_photo) {
      const cached = demoVerifyFallback(input.demo_photo, report.category);
      if (cached) ai = { ...cached, source: "cached" };
    }
  }

  const { error } = await verifications.insert({
    report_id: report.id,
    verdict: input.verdict,
    photo_url: input.photo === "device" ? PHOTO_NOT_STORED : input.photo === "demo" && input.demo_photo ? PHOTOS[input.demo_photo].src : null,
    lat: input.photo === "device" ? input.lat : null,
    lng: input.photo === "device" ? input.lng : null,
    device_id: input.device_id,
    ai_still_visible: ai?.source === "ai" ? ai.still_visible : null,
    ai_confidence: ai?.source === "ai" ? ai.confidence : null,
    ai_label: ai?.source === "ai" ? ai.label : null,
    ai_model: ai?.source === "ai" ? VERIFY_MODEL : null,
    ai_checked_at: ai?.source === "ai" ? new Date().toISOString() : null,
  });
  if (error) {
    // A no-photo vote before 008 is applied hits photo_url NOT NULL (23502). "db" surfaces it;
    // "auto" accepts the vote and lets the browser count it on the device.
    if (noPhoto && mode === "db") return { ...base, rejected_reason: "db_error" };
    return { ...base, accepted: true, stored: false, ai, ai_fallback_reason: aiFallback, call };
  }
  return { ...base, accepted: true, stored: true, ai, ai_fallback_reason: aiFallback, call };
}
