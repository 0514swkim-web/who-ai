export type ErrorCode =
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "PAYLOAD_TOO_LARGE"
  | "RATE_LIMITED"
  | "AI_BAD_RESPONSE"
  | "AI_UPSTREAM_ERROR"
  | "AI_DISABLED"
  | "INTERNAL_ERROR";

/** User-facing Korean messages (02_api_spec.md). Never include internal details. */
export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  INVALID_INPUT: "요청 형식이 올바르지 않습니다.",
  NOT_FOUND: "요청한 API를 찾을 수 없습니다.",
  PAYLOAD_TOO_LARGE: "요청이 너무 큽니다.",
  RATE_LIMITED: "요청이 많습니다. 잠시 후 다시 시도해 주세요.",
  AI_BAD_RESPONSE: "AI 응답을 이해하지 못했습니다. 다시 시도해 주세요.",
  AI_UPSTREAM_ERROR: "AI 응답이 늦거나 실패했습니다. 다시 시도해 주세요.",
  AI_DISABLED: "지금은 AI를 사용할 수 없습니다.",
  INTERNAL_ERROR: "서버 오류가 발생했습니다.",
};

const STATUS: Record<ErrorCode, number> = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  PAYLOAD_TOO_LARGE: 413,
  RATE_LIMITED: 429,
  AI_BAD_RESPONSE: 502,
  AI_UPSTREAM_ERROR: 502,
  AI_DISABLED: 503,
  INTERNAL_ERROR: 500,
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details?: string[];
  /** Seconds, sent as Retry-After for 429. */
  readonly retryAfter?: number;
  /** Internal reason for server logs only (never sent to the client). */
  readonly reason?: string;

  constructor(
    code: ErrorCode,
    opts: { details?: string[]; retryAfter?: number; reason?: string } = {},
  ) {
    super(ERROR_MESSAGES[code]);
    this.name = "ApiError";
    this.code = code;
    this.status = STATUS[code];
    if (opts.details) this.details = opts.details;
    if (opts.retryAfter !== undefined) this.retryAfter = opts.retryAfter;
    if (opts.reason) this.reason = opts.reason;
  }

  toBody(): { error: { code: ErrorCode; message: string; details?: string[] } } {
    return {
      error: {
        code: this.code,
        message: this.message,
        ...(this.code === "INVALID_INPUT" && this.details?.length ? { details: this.details } : {}),
      },
    };
  }
}
