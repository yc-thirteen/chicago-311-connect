/**
 * verify-photo contract (SPEC §4.4, §7.8). A neighbor's "Still broken" / "It's fixed" photo is
 * compared with the report's original photo: is the original problem still visible? The neighbor's
 * vote counts either way; the AI answer is extra evidence shown with an AiChip
 * ("AI: pothole still visible").
 */
import { z } from "zod";

export const VERIFY_RADIUS_M = 75;

export const VerifyInputSchema = z.object({
  /** uuid of an app-created report, or the demo_key (m1…) of a seeded one. */
  report_id: z.string().min(1).max(64),
  verdict: z.enum(["fixed", "still_broken"]),
  image_base64: z.string().min(100).max(1_600_000),
  media_type: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  device_id: z.string().min(4).max(128),
});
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
export type VerifyAi = z.infer<typeof VerifyOutputSchema> & { source: "ai" };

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
