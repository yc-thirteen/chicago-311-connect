/**
 * verify-photo as a TanStack Start server function (SPEC §4.4). Records a neighbor's "Still broken"
 * or "It's fixed" vote and compares their photo with the original. Prefer submitVerification() in
 * src/lib/ai/client.ts, which downscales the photo and supplies the device id.
 */
import { createServerFn } from "@tanstack/react-start";
import { VerifyInputSchema } from "@/lib/ai/verify";

export const verifyPhoto = createServerFn({ method: "POST" })
  .validator((data: unknown) => VerifyInputSchema.parse(data))
  .handler(async ({ data }) => {
    const [{ runVerifyPhoto }, { requestOrigins }] = await Promise.all([
      import("@/lib/ai/verify-photo.server"),
      import("./origins"),
    ]);
    return runVerifyPhoto(data, { origins: requestOrigins() });
  });
