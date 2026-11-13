/**
 * Server-only Jev call (TypeSafe "System One" model, slug JEV_MODEL) through the Lovable AI
 * gateway SDK (@lovable.dev/ai-gateway → querySystemOne, POST /v1/systemone). Same guarantees as
 * callClaude in anthropic.server.ts: an 8 s budget enforced with an AbortController (plus a race,
 * so a stuck call can never hang a request), no request when LOVABLE_API_KEY is missing, and
 * exactly one ai_calls row per attempt (timeouts and errors included).
 *
 * Jev answers typed questions about a `state` and returns numbers, not prose:
 *   score  → ordered levels (criteria[0] = level 0 …); `score` is the probability-weighted level
 *            index (0 … n-1), `probabilities` and `legend` are keyed "0", "1", …
 *   choice → one key of `criteria`, with a probability per option and a confidence
 *   noul   → probability (0–1) that a yes/no statement is true
 * Docs: https://docs.typesafe.ai/api/system-one
 *
 * The SDK is imported dynamically so it is only loaded on the server, inside the call.
 * Callers must keep personal data out of `state` (no device ids, names, emails, phone numbers);
 * scrubPersonal() helps with free text.
 */
import { AI_TIMEOUT_MS, JEV_MODEL, type AiCallInfo, type AiFunctionName } from "./models";
import { logAiCall } from "./log.server";

export type JevScoreQuestion = { type: "score"; instructions: string; criteria: string[] };
export type JevChoiceQuestion = {
  type: "choice";
  instructions: string;
  criteria: Record<string, string>;
};
export type JevNoulQuestion = {
  type: "noul";
  instructions: string;
  criteria?: { true?: string; false?: string };
};
export type JevQuestion = JevScoreQuestion | JevChoiceQuestion | JevNoulQuestion;

/** Raw answers keyed by question name. Read them with readScore / readChoice / readNoul. */
export type JevAnswers = Record<string, unknown>;

export type JevRequest<T> = {
  fn: AiFunctionName;
  reportId: string | null;
  questions: Record<string, JevQuestion>;
  state: string | Record<string, unknown>;
  /** Turns the answers into the caller's value; null = unusable answer (logged ok=false → fallback). */
  parse: (answers: JevAnswers) => T | null;
  timeoutMs?: number | undefined;
};

export type JevResult<T> =
  { ok: true; value: T; call: AiCallInfo } | { ok: false; error: string; call: AiCallInfo | null };

class JevTimeout extends Error {}

export async function callJev<T>(req: JevRequest<T>): Promise<JevResult<T>> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) return { ok: false, error: "LOVABLE_API_KEY is not set", call: null };

  const started = Date.now();
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const call: AiCallInfo = {
    fn: req.fn,
    model: JEV_MODEL,
    ms: 0,
    ok: false,
    input_tokens: 0,
    output_tokens: 0,
    cache_read_input_tokens: 0,
    cache_creation_input_tokens: 0,
  };

  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new JevTimeout("timeout"));
      }, req.timeoutMs ?? AI_TIMEOUT_MS);
    });
    const { querySystemOne } = await import("@lovable.dev/ai-gateway");
    const res: unknown = await Promise.race([
      querySystemOne(
        { model: JEV_MODEL, questions: req.questions, state: req.state },
        // No retries: a retry could not finish inside the 8 s budget anyway; the fallback is instant.
        { apiKey, signal: controller.signal, maxRetries: 0 },
      ),
      timeout,
    ]);
    call.ms = Date.now() - started;
    const body = isRecord(res) ? res : {};
    const usage = isRecord(body["usage"]) ? body["usage"] : {};
    call.input_tokens = finiteOr0(usage["input_tokens"]);
    call.output_tokens = finiteOr0(usage["output_tokens"]);
    if (!isRecord(body["answers"])) return { ok: false, error: "invalid_response", call };
    let value: T | null = null;
    try {
      value = req.parse(body["answers"]);
    } catch {
      value = null;
    }
    if (value == null) return { ok: false, error: "invalid_answer", call };
    call.ok = true;
    return { ok: true, value, call };
  } catch (e) {
    call.ms = Date.now() - started;
    return { ok: false, error: errorCode(e, controller.signal.aborted), call };
  } finally {
    clearTimeout(timer);
    // Every attempt is logged (one row per call), so per-report call counts stay exact.
    await logAiCall({ ...call, report_id: req.reportId });
  }
}

/** Short, non-sensitive error code for fallback_reason. GatewayError subclasses carry `code`. */
function errorCode(e: unknown, aborted: boolean): string {
  if (e instanceof JevTimeout || aborted) return "timeout";
  if (isRecord(e) && typeof e["code"] === "string")
    return e["code"] === "timeout" ? "timeout" : `gateway_${e["code"]}`;
  return "error";
}

/* ---------------- Reading answers (pure; null = invalid → caller falls back) ---------------- */

/**
 * A score answer as 0–1 (0 = lowest level, 1 = highest). Prefers the per-level probabilities
 * (expected level / (n-1)); otherwise uses `score` as the documented level index 0…n-1.
 * Anything outside that range, or of the wrong type, is invalid. Always clamped to 0–1.
 */
export function readScore(
  answers: JevAnswers,
  key: string,
  criteria: string[],
): { value: number; confidence: number | null } | null {
  const a = answers[key];
  const n = criteria.length;
  if (!isRecord(a) || a["type"] !== "score" || n < 2) return null;
  const top = n - 1;
  const confidence =
    typeof a["confidence"] === "number" && Number.isFinite(a["confidence"])
      ? clamp01(a["confidence"])
      : null;

  const expected = expectedLevel(a["probabilities"], a["legend"], criteria);
  if (expected != null) return { value: clamp01(expected / top), confidence };

  const s = a["score"];
  if (typeof s !== "number" || !Number.isFinite(s) || s < 0 || s > top) return null;
  return { value: clamp01(s / top), confidence };
}

/** Same as readScore, but maps each level to its own value (e.g. [0.2, 0.5, 0.8, 1]). */
export function readScoreAs(
  answers: JevAnswers,
  key: string,
  criteria: string[],
  values: number[],
): number | null {
  const a = answers[key];
  if (
    !isRecord(a) ||
    a["type"] !== "score" ||
    values.length !== criteria.length ||
    criteria.length < 2
  )
    return null;
  const dist = levelDistribution(a["probabilities"], a["legend"], criteria);
  if (dist) return clamp01(dist.reduce((sum, p, i) => sum + p * values[i]!, 0));
  const unit = readScore(answers, key, criteria);
  if (!unit) return null;
  // Linear interpolation between neighboring level values.
  const pos = unit.value * (values.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.min(values.length - 1, lo + 1);
  return clamp01(values[lo]! + (values[hi]! - values[lo]!) * (pos - lo));
}

/** A choice answer that must be one of `allowed`. */
export function readChoice<K extends string>(
  answers: JevAnswers,
  key: string,
  allowed: readonly K[],
): { choice: K; confidence: number | null } | null {
  const a = answers[key];
  if (!isRecord(a) || a["type"] !== "choice" || typeof a["choice"] !== "string") return null;
  const choice = allowed.find((k) => k === a["choice"]);
  if (!choice) return null;
  const confidence =
    typeof a["confidence"] === "number" && Number.isFinite(a["confidence"])
      ? clamp01(a["confidence"])
      : null;
  return { choice, confidence };
}

/** A noul answer: probability 0–1 that the statement is true. */
export function readNoul(answers: JevAnswers, key: string): number | null {
  const a = answers[key];
  if (!isRecord(a) || a["type"] !== "noul") return null;
  const v = a["noul"];
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1) return null;
  return v;
}

/** Probability per level (index = criteria position), normalized; null if missing or unusable. */
function levelDistribution(
  probabilities: unknown,
  legend: unknown,
  criteria: string[],
): number[] | null {
  if (!isRecord(probabilities)) return null;
  const n = criteria.length;
  const dist = new Array<number>(n).fill(0);
  let total = 0;
  for (const [k, p] of Object.entries(probabilities)) {
    if (typeof p !== "number" || !Number.isFinite(p) || p < 0) return null;
    // The legend maps each key to the criteria text we sent; fall back to the numeric key.
    const text = isRecord(legend) ? legend[k] : undefined;
    const byText = typeof text === "string" ? criteria.indexOf(text) : -1;
    const idx = byText >= 0 ? byText : /^\d+$/.test(k) ? Number(k) : -1;
    if (idx < 0 || idx >= n) return null;
    dist[idx]! += p;
    total += p;
  }
  // Probabilities should sum to ~1; reject anything far off rather than guess.
  if (total < 0.5 || total > 1.5) return null;
  return dist.map((p) => p / total);
}

function expectedLevel(probabilities: unknown, legend: unknown, criteria: string[]): number | null {
  const dist = levelDistribution(probabilities, legend, criteria);
  return dist ? dist.reduce((sum, p, i) => sum + p * i, 0) : null;
}

/* ---------------- Privacy ---------------- */

/** Remove emails, phone numbers, URLs and long digit runs from free text before it goes to Jev. */
export function scrubPersonal(text: string, max = 300): string {
  return text
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, "[email]")
    .replace(/\bhttps?:\/\/\S+/gi, "[link]")
    .replace(/(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, "[phone]")
    .replace(/\b\d{7,}\b/g, "[number]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/* ---------------- helpers ---------------- */

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function finiteOr0(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}
function clamp01(v: number) {
  return Math.min(1, Math.max(0, v));
}
