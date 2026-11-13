/**
 * In-app voice report (/resident/voice). Same pipeline as the Siri endpoint, but called as a
 * TanStack server function so the browser never needs SHORTCUT_TOKEN. Source = 'voice'.
 */
import { createServerFn } from "@tanstack/react-start";
import { VoiceInputSchema } from "./input";

export const submitVoiceReport = createServerFn({ method: "POST" })
  .validator((data: unknown) => VoiceInputSchema.parse(data))
  .handler(async ({ data }) => {
    const { handleVoiceReport, defaultVoiceDeps } = await import("./handler.server");
    return handleVoiceReport(data, "voice", await defaultVoiceDeps());
  });
