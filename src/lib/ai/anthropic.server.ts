/**
 * Server-only Claude Messages API call via the Lovable AI gateway, with an 8 s timeout and
 * per-call logging using the built-in AI connector SDK.
 * LOVABLE_API_KEY is read from the server environment (managed Lovable secret); it never
 * reaches browser code. The gateway speaks the Anthropic Messages format, so request and
 * response shapes are unchanged — only the URL and auth header differ.
 */
import { AI_TIMEOUT_MS, type AiCallInfo, type AiFunctionName } from "./models";
import { logAiCall } from "./log.server";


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
  const started = Date.now();
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error("timeout")); }, req.timeoutMs ?? AI_TIMEOUT_MS);
  });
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
    const { generateMessage } = await import("@lovable.dev/ai-gateway");
    const content = req.content.map((block): TextBlock | { type: "image"; source: { type: "base64"; data: string; media_type: "image/jpeg" | "image/png" | "image/webp" | "image/gif" } } => {
      if (block.type === "text") return block;
      const media_type = block.source.media_type;
      if (media_type !== "image/jpeg" && media_type !== "image/png" && media_type !== "image/webp" && media_type !== "image/gif")
        throw new Error("Unsupported image type");
      return { ...block, source: { ...block.source, media_type } };
    });
    const common = {
      max_tokens: req.maxTokens,
      system: req.system,
      messages: [{ role: "user" as const, content }],
    };
    const options = { signal: controller.signal, maxRetries: 0 };
    // Prompt caching is supported by both selected Claude models.
    const body = await Promise.race([req.model === "anthropic/claude-sonnet-5"
      ? await generateMessage({ ...common, model: "anthropic/claude-sonnet-5",
          output_config: { ...(req.schema ? { format: { type: "json_schema" as const, schema: req.schema } } : {}), ...(req.effort ? { effort: req.effort } : {}) },
        }, options)
      : req.model === "anthropic/claude-haiku-4-5"
        ? await generateMessage({ ...common, model: "anthropic/claude-haiku-4-5",
            ...(req.schema ? { output_config: { format: { type: "json_schema" as const, schema: req.schema } } } : {}),
          }, options)
        : (() => { throw new Error("Unsupported Claude model"); })(), timeout]);
    call.ms = Date.now() - started;
    call.input_tokens = body.usage?.input_tokens ?? 0;
    call.output_tokens = body.usage?.output_tokens ?? 0;
    call.cache_read_input_tokens = body.usage?.cache_read_input_tokens ?? 0;
    call.cache_creation_input_tokens = body.usage?.cache_creation_input_tokens ?? 0;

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
