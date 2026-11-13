/**
 * analyze-photo as a TanStack Start server function (SPEC §12.1, §7.8).
 * The handler runs on the server only; the client bundle gets an RPC stub.
 *
 * Call from the report flow after a photo is taken (NOT for a +1, which makes no AI call):
 *   const res = await analyzePhoto({ data: { image_base64, media_type: "image/jpeg", lat, lng, city_id: "chicago", hint_category } });
 *   res.result  → fields for AiFieldReveal; res.source → "ai" | "cached_fallback"; res.call → log entry
 * Pair with recordAiCall(reportId, res.call) from src/lib/ai/client.ts for the per-report count.
 */
import { createServerFn } from "@tanstack/react-start";
import { AnalyzePhotoInputSchema } from "@/lib/ai/intake";

export const analyzePhoto = createServerFn({ method: "POST" })
  .validator((data: unknown) => AnalyzePhotoInputSchema.parse(data))
  .handler(async ({ data }) => {
    const { runAnalyzePhoto } = await import("@/lib/ai/analyze-photo.server");
    return runAnalyzePhoto(data);
  });
