import Anthropic from "@anthropic-ai/sdk";
import type { AppConfig } from "./config.js";
import { ApiError } from "./errors.js";
import { logger } from "./logger.js";
import { parseQuestion, parseSummary, type ParseResult } from "./parse.js";
import { buildQuestionMessage, buildSummaryMessage, type Prompts } from "./prompts.js";
import type { HistoryItem, Question, ThemeId } from "./schemas.js";

/** What routes need from the AI layer. Swappable for tests. */
export interface AiService {
  generateQuestion(theme: ThemeId, history: readonly HistoryItem[]): Promise<Question>;
  generateSummary(theme: ThemeId, history: readonly HistoryItem[]): Promise<string>;
}

/** Total time budget per API request (all attempts combined). */
const DEADLINE_MS = 20_000;
/**
 * max_tokens: Claude Opus 5.5 always thinks and thinking tokens count toward
 * max_tokens, so the 300/600 in the spec would truncate. Effort is kept low instead.
 */
const MAX_TOKENS_QUESTION = 8_000;
const MAX_TOKENS_SUMMARY = 8_000;
/** 1 initial call + 1 retry when the output fails parsing/validation. */
const MAX_ATTEMPTS = 2;

/** Models that accept server-side refusal fallbacks (`fallbacks: "default"`). */
const FALLBACK_MODELS = new Set([
  "claude-opus-5-5",
  "claude-opus-5",
  "claude-fable-5-1",
  "claude-sonnet-5-5",
]);

type CallOutcome = { kind: "text"; text: string } | { kind: "refusal" } | { kind: "truncated" };

/** Map SDK errors to API errors. Most specific first. */
export function mapAnthropicError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    return new ApiError("AI_DISABLED", { reason: `anthropic_auth_${err.status}` });
  }
  if (err instanceof Anthropic.RateLimitError) {
    const ra = Number(err.headers?.get("retry-after"));
    return new ApiError("RATE_LIMITED", {
      retryAfter: Number.isFinite(ra) && ra > 0 ? Math.ceil(ra) : 30,
      reason: "anthropic_rate_limited",
    });
  }
  if (err instanceof Anthropic.APIUserAbortError) {
    return new ApiError("AI_UPSTREAM_ERROR", { reason: "deadline_exceeded" });
  }
  if (err instanceof Anthropic.APIConnectionTimeoutError) {
    return new ApiError("AI_UPSTREAM_ERROR", { reason: "anthropic_timeout" });
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return new ApiError("AI_UPSTREAM_ERROR", { reason: "anthropic_connection" });
  }
  if (err instanceof Anthropic.APIError) {
    return new ApiError("AI_UPSTREAM_ERROR", { reason: `anthropic_status_${err.status ?? "unknown"}` });
  }
  return new ApiError("AI_UPSTREAM_ERROR", { reason: "unknown_upstream_error" });
}

export class ClaudeAiService implements AiService {
  private readonly client: Anthropic;

  constructor(
    private readonly config: AppConfig,
    private readonly prompts: Prompts,
  ) {
    if (!config.apiKey) throw new Error("ClaudeAiService requires an API key");
    // maxRetries: 1 covers transient 429/5xx/connection errors; the overall
    // deadline below keeps the whole request within DEADLINE_MS.
    this.client = new Anthropic({ apiKey: config.apiKey, maxRetries: 1, timeout: DEADLINE_MS });
  }

  async generateQuestion(theme: ThemeId, history: readonly HistoryItem[]): Promise<Question> {
    const content = buildQuestionMessage(this.prompts.themes[theme], history);
    return this.runWithRetry(content, MAX_TOKENS_QUESTION, (text) => parseQuestion(text, history));
  }

  async generateSummary(theme: ThemeId, history: readonly HistoryItem[]): Promise<string> {
    const content = buildSummaryMessage(this.prompts.themes[theme], history);
    return this.runWithRetry(content, MAX_TOKENS_SUMMARY, parseSummary);
  }

  private async runWithRetry<T>(
    content: string,
    maxTokens: number,
    parse: (text: string) => ParseResult<T>,
  ): Promise<T> {
    const deadline = Date.now() + DEADLINE_MS;
    let lastReason = "unknown";

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const remaining = deadline - Date.now();
      if (remaining <= 500) throw new ApiError("AI_UPSTREAM_ERROR", { reason: "deadline_exceeded" });

      let outcome: CallOutcome;
      try {
        outcome = await this.call(content, maxTokens, remaining);
      } catch (err) {
        throw mapAnthropicError(err);
      }

      if (outcome.kind === "refusal") {
        // The server already tried its fallback chain; retrying the same prompt won't help.
        throw new ApiError("AI_BAD_RESPONSE", { reason: "refusal" });
      }
      if (outcome.kind === "truncated") {
        lastReason = "max_tokens";
      } else {
        const result = parse(outcome.text);
        if (result.ok) return result.value;
        lastReason = result.reason;
      }
      logger.warn("ai_output_rejected", { attempt, reason: lastReason });
    }
    throw new ApiError("AI_BAD_RESPONSE", { reason: lastReason });
  }

  private async call(content: string, maxTokens: number, timeoutMs: number): Promise<CallOutcome> {
    const { model, effort } = this.config;
    const useFallbacks = FALLBACK_MODELS.has(model);
    const signal = AbortSignal.timeout(timeoutMs);

    const response = await this.client.beta.messages.create(
      {
        model,
        max_tokens: maxTokens,
        system: this.prompts.system,
        messages: [{ role: "user", content }],
        ...(effort ? { output_config: { effort } } : {}),
        ...(useFallbacks
          ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
          : {}),
      },
      { signal, timeout: timeoutMs },
    );

    if (response.stop_reason === "refusal") return { kind: "refusal" };
    if (response.stop_reason === "max_tokens") return { kind: "truncated" };

    const text = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();
    return { kind: "text", text };
  }
}
