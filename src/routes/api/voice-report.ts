/**
 * POST /api/voice-report — the iPhone Shortcut endpoint (SPEC §5.2).
 *   Headers: Content-Type: application/json, x-shortcut-token: <SHORTCUT_TOKEN>
 *   Body:    { "text": "...", "lat": 41.79, "lng": -87.59 }
 *   Returns: { "spoken": "Got it. Pothole near E 55th St. ...", "report_id": "<uuid>", ... }
 * The Shortcut reads `spoken` and speaks it. The token is checked in constant time.
 */
import { createFileRoute } from "@tanstack/react-router";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type, x-shortcut-token",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...CORS } });
}

export const Route = createFileRoute("/api/voice-report")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        const { tokensMatch } = await import("@/lib/voice/rules");
        const secret = process.env["SHORTCUT_TOKEN"];
        if (!secret) return json({ error: "SHORTCUT_TOKEN is not set on the server", spoken: "Voice reports aren't set up yet." }, 500);
        if (!(await tokensMatch(request.headers.get("x-shortcut-token"), secret))) {
          return json({ error: "Missing or wrong x-shortcut-token", spoken: "Sorry, this shortcut isn't authorized." }, 401);
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return json({ error: "Body must be JSON: { text, lat, lng }", spoken: "Sorry, I didn't get that." }, 400);
        }
        const { VoiceInputSchema } = await import("@/lib/voice/input");
        const { handleVoiceReport, defaultVoiceDeps } = await import("@/lib/voice/handler.server");
        const parsed = VoiceInputSchema.safeParse(body);
        if (!parsed.success) {
          return json({ error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "), spoken: "Sorry, I didn't get that. Try again." }, 400);
        }
        try {
          const res = await handleVoiceReport(parsed.data, "shortcut", await defaultVoiceDeps());
          return json(res);
        } catch (e) {
          console.error("[voice-report]", e);
          return json({ error: "Could not save the report", spoken: "Sorry, I couldn't save that. Try again in a minute." }, 502);
        }
      },
    },
  },
});
