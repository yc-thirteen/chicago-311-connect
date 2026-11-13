/**
 * City Report yearly summary as a TanStack Start server function. mode "read" returns the saved
 * summary (no AI call, used on page load); mode "generate" runs only when City staff press
 * "Write with Claude", and reuses the saved summary when the numbers haven't changed.
 */
import { createServerFn } from "@tanstack/react-start";
import { CityReportRequestSchema } from "@/lib/ai/city-report";

export const cityReportSummary = createServerFn({ method: "POST" })
  .validator((data: unknown) => CityReportRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const { runCityReport } = await import("@/lib/ai/city-report.server");
    return runCityReport(data);
  });
