/**
 * Server-only Claude Messages API call via the Lovable AI gateway, with an 8 s timeout and
 * per-call logging. Uses fetch (no SDK dependency, works in the Cloudflare Worker runtime).
 * LOVABLE_API_KEY is read from the server environment (managed Lovable secret); it never
 * reaches browser code. The gateway speaks the Anthropic Messages format, so request and
 * response shapes are unchanged — only the URL and auth header differ.
 */
import { AI_TIMEOUT_MS, type AiCallInfo, type AiFunctionName } from "./models";
import { logAiCall } from "./log.server";

const API_URL = "https://ai.gateway.lovable.dev/v1/messages";

type TextBlock = { type: "text"; text: string; cache_control?: { type: "ephemeral" } };
export type ImageBlock = { type: "image"; source: { type: "base64"; media_type: string; data: string } };

export type ClaudeRequest = {
  fn: AiFunctionName;
  reportId: string | null;
  model: string;
  system: TextBlock[];
  content: (TextBlock | ImageBlock)[];
  maxTokens: number;
  /** JSON schema for structured outputs (output_config.format). */
  schema?: Record<string, unknown> | undefined;
  /** Override the 8 s budget (only for precomputed, off-click work such as draft work orders). */
  timeoutMs?: number | undefined;
  /** output_config.effort. Only send it to models that accept it (Sonnet 5 yes; Haiku 4.5 rejects it). */
  effort?: "low" | "medium" | "high" | undefined;
};

export type ClaudeResult =
  | { ok: true; text: string; call: AiCallInfo }
  | { ok: false; error: string; call: AiCallInfo | null };

export async function callClaude(req: ClaudeRequest): Promise<ClaudeResult> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) return { ok: false, error: "LOVABLE_API_KEY is not set", call: null };

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), req.timeoutMs ?? AI_TIMEOUT_MS);
  const call: AiCallInfo = {
    fn: req.fn,
    model: req.model,
    ms: 0,
    ok: false,
    input_tokens: 0,
    output_tokens: 0,
    cache_read_input_tokens: 0,
    cache_creation_input_tokens: 0,
  };

  try {
    const res = await fetch(API_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: req.model,
        max_tokens: req.maxTokens,
        // claude-haiku-4-5 has no effort parameter; JSON schema keeps answers structured.
        output_config: {
          ...(req.schema ? { format: { type: "json_schema", schema: req.schema } } : {}),
          ...(req.effort ? { effort: req.effort } : {}),
        },
        system: req.system,
        messages: [{ role: "user", content: req.content }],
      }),
    });
    const body = (await res.json()) as {
      content?: { type: string; text?: string }[];
      stop_reason?: string;
      usage?: Partial<Record<keyof AiCallInfo, number>>;
      error?: { message?: string };
    };
    call.ms = Date.now() - started;
    call.input_tokens = body.usage?.input_tokens ?? 0;
    call.output_tokens = body.usage?.output_tokens ?? 0;
    call.cache_read_input_tokens = body.usage?.cache_read_input_tokens ?? 0;
    call.cache_creation_input_tokens = body.usage?.cache_creation_input_tokens ?? 0;

    if (!res.ok) return { ok: false, error: `HTTP ${res.status}: ${body.error?.message ?? "error"}`, call };
    if (body.stop_reason === "refusal") return { ok: false, error: "refusal", call };
    if (body.stop_reason === "max_tokens") return { ok: false, error: "max_tokens", call };
    const text = (body.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
    call.ok = true;
    return { ok: true, text, call };
  } catch (e) {
    call.ms = Date.now() - started;
    return { ok: false, error: controller.signal.aborted ? "timeout" : String(e), call };
  } finally {
    clearTimeout(timer);
    // Every attempt is logged, including timeouts and errors, so per-report call counts are exact.
    await logAiCall({ ...call, report_id: req.reportId });
  }
}

/** Strip ``` fences and parse JSON; null if it isn't valid JSON. */
export function parseJsonText(text: string): unknown {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}
