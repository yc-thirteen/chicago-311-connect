/** Shared (client + server) shapes for voice reports. No server imports here. */
import { z } from "zod";
import type { Category } from "@/lib/demo-content";

export const VoiceInputSchema = z.object({
  text: z.string().trim().min(1, "text is empty").max(500, "text is longer than 500 characters"),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});
export type VoiceInput = z.infer<typeof VoiceInputSchema>;

export type VoiceResponse = {
  spoken: string;
  /** Database id of the report that was created or joined. */
  report_id: string;
  /** Id the app's tracker uses: the seed key (m1…) for demo reports, otherwise report_id. */
  app_id: string;
  action: "created" | "plus_one";
  category: Category;
  urgency: number;
  department: string;
  routed_to_state: boolean;
  street: string | null;
  classified_by: "ai" | "fallback";
};

