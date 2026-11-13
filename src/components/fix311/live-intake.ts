/**
 * Live photo reading for the resident report flow (SPEC §12.1). Browser-side helpers only:
 * downscale the photo, call the analyze-photo server function (it holds the credentials), and
 * map its JSON into the six editable fields. Demo tiles never come here (cached, no AI call),
 * and a +1 never calls AI.
 */
import { analyzePhoto } from "@/server-fns/analyze-photo.functions";
import type { AiCallInfo } from "@/lib/ai/models";
import type { IntakeResult } from "@/lib/ai/intake";
import { DEMO_POINT } from "@/lib/config";
import type { AiField, Category, DemoPhotoKey } from "@/lib/demo-content";
import { distanceM } from "@/lib/geo";
import { categoryFor, type ReportCategory } from "@/lib/report-categories";
import type { Report } from "@/lib/reports-store";

export const AI_TIMEOUT_MS = 8_000;
export const MIN_CONFIDENCE = 0.6;
const MAX_EDGE = 1280;
const MAX_BASE64 = 1_000_000;

const LABEL: Record<Category, string> = {
  pothole: "Pothole",
  streetlight: "Streetlight out",
  trash: "Dumped trash",
  rodents: "Rats",
  graffiti: "Graffiti",
  sidewalk: "Broken sidewalk",
  tree: "Fallen tree branch",
  ice: "Ice on road",
  snow: "Snow on road",
  flooding: "Flooding",
};
const PHOTO: Partial<Record<Category, DemoPhotoKey>> = {
  sidewalk: "tilePothole",
  tree: "tilePothole",
  snow: "tileIce",
  flooding: "tileIce",
};

/** Downscale to ≤ 1280 px on the long edge, JPEG ~0.8, and keep the base64 under ~1 MB. */
export async function photoToBase64(
  file: File,
): Promise<{ base64: string; mediaType: "image/jpeg" }> {
  const bitmap = await createImageBitmap(file);
  let edge = Math.min(MAX_EDGE, Math.max(bitmap.width, bitmap.height));
  let quality = 0.8;
  for (let i = 0; i < 4; i++) {
    const scale = edge / Math.max(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const base64 = canvas.toDataURL("image/jpeg", quality).split(",")[1] ?? "";
    if (base64.length <= MAX_BASE64 || i === 3) {
      bitmap.close();
      return { base64, mediaType: "image/jpeg" };
    }
    edge = Math.round(edge * 0.8);
    quality = Math.max(0.6, quality - 0.1);
  }
  throw new Error("unreachable");
}

export type LiveIntake =
  | { ok: true; result: IntakeResult; call: AiCallInfo | null }
  | { ok: false; reason: string; call: AiCallInfo | null };

/** One analyze-photo call with the 8 s budget. Any failure or a weak answer → ok: false. */
export async function readPhoto(file: File, at: { lat: number; lng: number }): Promise<LiveIntake> {
  let call: AiCallInfo | null = null;
  try {
    const { base64, mediaType } = await photoToBase64(file);
    const timeout = new Promise<"timeout">((r) => setTimeout(() => r("timeout"), AI_TIMEOUT_MS));
    const res = await Promise.race([
      analyzePhoto({
        data: {
          image_base64: base64,
          media_type: mediaType,
          lat: at.lat,
          lng: at.lng,
          city_id: "chicago",
        },
      }),
      timeout,
    ]);
    if (res === "timeout") return { ok: false, reason: "timeout", call };
    call = res.call;
    if (res.source !== "ai") return { ok: false, reason: res.fallback_reason ?? "fallback", call };
    if (res.result.confidence < MIN_CONFIDENCE)
      return { ok: false, reason: "low_confidence", call };
    if (!res.result.is_city_issue || res.result.category === "other")
      return { ok: false, reason: "not_city_issue", call };
    return { ok: true, result: res.result, call };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "error", call };
  }
}

function sizeText(r: IntakeResult) {
  const { width_in: w, depth_in: d } = r.size;
  const ft = (inches: number) =>
    inches >= 18 ? `~${Math.round(inches / 12)} ft` : `~${Math.round(inches)} in`;
  if (w && d) return `${ft(w)} wide, ~${Math.round(d)} in deep`;
  if (w) return `${ft(w)} wide`;
  return "Not visible in the photo";
}

function urgencyText(severity: number) {
  return severity >= 4 ? "High" : severity === 3 ? "Medium" : "Low";
}

const HAZARD_TEXT = { pedestrians: "pedestrians", bikes: "people on bikes", cars: "cars" } as const;

/** Map the model's answer into the same six editable fields the demo tiles use. */
export function intakeToCategory(r: IntakeResult, address: string): ReportCategory {
  const key = r.category as Category;
  const tile = categoryFor(key);
  const fields: AiField[] = [
    { key: "problem", label: "Problem", value: LABEL[key], reason: r.reasons.category },
    {
      key: "sr_type",
      label: "City request type",
      value: r.sr_type,
      reason: "Picked from the City's request types",
    },
    {
      key: "department",
      label: "Department",
      value: r.department,
      reason: "Handles this request type",
    },
    {
      key: "size",
      label: "Size",
      value: sizeText(r),
      reason: r.reasons.size ?? "Nothing in the photo gives scale",
    },
    {
      key: "urgency",
      label: "Urgency",
      value: urgencyText(r.severity),
      reason: r.severity_reason || `Risk to ${HAZARD_TEXT[r.hazard_to]}`,
      options: ["Low", "Medium", "High"],
      kind: "urgency",
    },
    {
      key: "location",
      label: "Location",
      value: address,
      reason: "From your phone's location",
      kind: "location",
    },
  ];
  return {
    key,
    label: LABEL[key],
    photo: tile?.photo ?? PHOTO[key] ?? "tilePothole",
    title: r.title || tile?.title || LABEL[key],
    fields,
    duplicates: 0,
    ...(key === "ice" || key === "snow" || key === "flooding" ? { hazard: true } : {}),
  };
}

/**
 * Duplicate check after a live read: an open report of the same category within 50 m, or the
 * hero pothole (m1) for potholes near Harper Center. Returns the report to +1, if any.
 */
export function findDuplicate(
  category: Category,
  at: { lat: number; lng: number },
  reports: Report[],
): Report | null {
  const open = reports.filter(
    (r) => r.category === category && r.status !== "verified_fixed" && r.kind !== "road_work",
  );
  const near = open
    .map((r) => ({ r, d: distanceM(at, r) }))
    .filter((x) => x.d <= 50)
    .sort((a, b) => a.d - b.d)[0];
  if (near) return near.r;
  if (category === "pothole" && distanceM(at, DEMO_POINT) <= 150)
    return reports.find((r) => r.id === "m1") ?? null;
  return null;
}
