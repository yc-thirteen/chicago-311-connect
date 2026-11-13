/**
 * verify-photo contract (SPEC §4.4, §7.8). A neighbor's "Still broken" / "It's fixed" photo is
 * compared with the report's original photo: is the original problem still visible? The neighbor's
 * vote counts either way; the AI answer is extra evidence shown with an AiChip
 * ("AI: pothole still visible").
 */
import { z } from "zod";

export const VERIFY_RADIUS_M = 75;

/** Demo photos a neighbor can use instead of the camera ("Use demo photo"; skips the 75 m check). */
export const VERIFY_DEMO_PHOTOS = ["neighbor1", "neighbor2", "neighbor3", "potholeAfter", "trashAfter", "graffitiAfter", "tileIce", "tilePothole", "tileTrash", "tileGraffiti", "tileRats", "tileStreetlight", "potholeEllis"] as const;
export type VerifyDemoPhoto = (typeof VERIFY_DEMO_PHOTOS)[number];

export const VerifyInputSchema = z
  .object({
    /** uuid of an app-created report, or the demo_key (m1…) of a seeded one. */
    report_id: z.string().min(1).max(64),
    verdict: z.enum(["fixed", "still_broken"]),
    /** "device" = the neighbor's own photo, "demo" = a demo photo, "none" = "Confirm without photo". */
    photo: z.enum(["device", "demo", "none"]).default("device"),
    image_base64: z.string().min(100).max(1_600_000).nullable().optional(),
    media_type: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]).nullable().optional(),
    demo_photo: z.enum(VERIFY_DEMO_PHOTOS).nullable().optional(),
    lat: z.number().min(-90).max(90).nullable(),
    lng: z.number().min(-180).max(180).nullable(),
    device_id: z.string().min(4).max(128),
  })
  .refine((v) => v.photo !== "device" || (!!v.image_base64 && !!v.media_type), { message: "device photo missing" })
  .refine((v) => v.photo !== "demo" || !!v.demo_photo, { message: "demo photo missing" });
export type VerifyInput = z.input<typeof VerifyInputSchema>;

export const VERIFY_SYSTEM = `You check neighbor photos for a Chicago 311 app.
Image 1 is the original report photo. Image 2 is a new photo a neighbor just took at the same place.
Question: is the original problem still visible in image 2?
still_visible: true if the problem in image 1 is still there in image 2, false if it looks fixed or cleared.
confidence: 0 to 1. Use a low confidence if image 2 doesn't show the same spot or is unclear.
label: under 6 words, lowercase, e.g. "pothole still visible" or "pothole looks patched".
Return only JSON matching the schema.`;

export const VERIFY_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["still_visible", "confidence", "label"],
  properties: {
    still_visible: { type: "boolean" },
    confidence: { type: "number" },
    label: { type: "string" },
  },
};

export const VerifyOutputSchema = z.object({
  still_visible: z.boolean(),
  confidence: z.number().min(0).max(1),
  label: z.string().min(2).max(60),
});
export type VerifyAi = z.infer<typeof VerifyOutputSchema> & { source: "ai" | "cached" };

/**
 * Cached answers for the demo photos, used only when the live check can't run (no key, timeout,
 * error), so the stage demo never hangs. Keyed by demo photo; the UI still shows the AiChip.
 */
export const DEMO_VERIFY_CACHE: Partial<Record<VerifyDemoPhoto, Omit<VerifyAi, "source">>> = {
  neighbor1: { still_visible: true, confidence: 0.86, label: "pothole still visible" },
  neighbor2: { still_visible: true, confidence: 0.84, label: "pothole still visible" },
  neighbor3: { still_visible: true, confidence: 0.8, label: "pothole still visible" },
  potholeAfter: { still_visible: false, confidence: 0.82, label: "pothole looks patched" },
  trashAfter: { still_visible: false, confidence: 0.85, label: "alley looks cleared" },
  graffitiAfter: { still_visible: false, confidence: 0.83, label: "graffiti painted over" },
  tileIce: { still_visible: true, confidence: 0.78, label: "ice still on the road" },
  tileTrash: { still_visible: true, confidence: 0.8, label: "dumped trash still there" },
  tileGraffiti: { still_visible: true, confidence: 0.8, label: "graffiti still visible" },
};

const HAZARDS = new Set(["ice", "snow", "flooding"]);

/** The cached answer for a demo photo on this kind of report, or null (then the UI shows no AI line). */
export function demoVerifyFallback(photo: VerifyDemoPhoto, category: string): Omit<VerifyAi, "source"> | null {
  if (HAZARDS.has(category) && photo === "potholeAfter") return { still_visible: false, confidence: 0.76, label: "road looks clear" };
  return DEMO_VERIFY_CACHE[photo] ?? null;
}

/** Which demo photo "Use demo photo" sends for this vote: a matching "after" or "still there" shot. */
export function demoPhotoFor(verdict: "fixed" | "still_broken", category: string): VerifyDemoPhoto {
  if (verdict === "fixed") {
    if (category === "trash") return "trashAfter";
    if (category === "graffiti") return "graffitiAfter";
    return "potholeAfter"; // a clear, patched street: also reads as "cleared" for ice, snow, flooding
  }
  if (HAZARDS.has(category)) return "tileIce";
  const still: Record<string, VerifyDemoPhoto> = {
    trash: "tileTrash",
    graffiti: "tileGraffiti",
    rodents: "tileRats",
    streetlight: "tileStreetlight",
  };
  return still[category] ?? "neighbor2";
}

/** Text for the AiChip line: "AI: pothole still visible". */
export function aiVerifyLabel(ai: { label: string } | null): string | null {
  return ai ? `AI: ${ai.label.replace(/\.$/, "")}` : null;
}

export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
