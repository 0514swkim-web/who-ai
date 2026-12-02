import { HEALTH_TIMEOUT_MS, REQUEST_TIMEOUT_MS, TEXT } from "../constants";
import type { ApiErrorInfo, HistoryItem, Question, ThemeId } from "../types";

/** 화면에 표시할 수 있는 API 에러 */
export class ApiError extends Error {
  readonly code: string;
  constructor(info: ApiErrorInfo) {
    super(info.message);
    this.name = "ApiError";
    this.code = info.code;
  }
  toInfo(): ApiErrorInfo {
    return { code: this.code, message: this.message };
  }
}

export function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

/** 알 수 없는 에러를 화면용 ApiErrorInfo로 변환 */
export function toErrorInfo(err: unknown): ApiErrorInfo {
  if (err instanceof ApiError) return err.toInfo();
  // 네트워크 오류·타임아웃은 AI_UPSTREAM_ERROR 와 동일하게 처리 (02_api_spec.md)
  return { code: "AI_UPSTREAM_ERROR", message: TEXT.timeoutError };
}

/** `{ error: { code, message } }` 파싱. 실패 시 기본 문구 */
export async function parseErrorBody(res: Response): Promise<ApiErrorInfo> {
  try {
    const body: unknown = await res.json();
    const error = (body as { error?: { code?: unknown; message?: unknown } })?.error;
    if (error && typeof error.message === "string" && error.message.trim()) {
      return {
        code: typeof error.code === "string" ? error.code : `HTTP_${res.status}`,
        message: error.message,
      };
    }
  } catch {
    /* 본문이 JSON이 아님 — 기본 문구 사용 */
  }
  return { code: `HTTP_${res.status}`, message: TEXT.defaultError };
}

/** 외부 signal(사용자 abort)과 타임아웃을 합친 signal */
function withTimeout(timeoutMs: number, external?: AbortSignal): AbortSignal {
  // AbortSignal.any/timeout 미지원 구형 모바일 브라우저도 고려해 직접 조합
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException("timeout", "TimeoutError")), timeoutMs);
  const onAbort = () => controller.abort(external?.reason);
  if (external?.aborted) onAbort();
  else external?.addEventListener("abort", onAbort, { once: true });
  controller.signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  return controller.signal;
}

async function postJson<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: withTimeout(REQUEST_TIMEOUT_MS, signal),
    });
  } catch (err) {
    if (signal?.aborted) throw err; // 사용자가 취소 — 호출부에서 무시
    throw new ApiError(toErrorInfo(err)); // 네트워크/타임아웃
  }
  if (!res.ok) throw new ApiError(await parseErrorBody(res));
  try {
    return (await res.json()) as T;
  } catch {
    throw new ApiError({ code: "AI_BAD_RESPONSE", message: TEXT.defaultError });
  }
}

/** history는 필드 4개만 보낸다 (02_api_spec.md) */
function cleanHistory(history: readonly HistoryItem[]): HistoryItem[] {
  return history.map(({ axis, a, b, choice }) => ({ axis, a, b, choice }));
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

/** GET /api/health — 실패하면 aiEnabled=false 로 취급 */
export async function fetchAiEnabled(): Promise<boolean> {
  try {
    const res = await fetch("/api/health", { signal: withTimeout(HEALTH_TIMEOUT_MS) });
    if (!res.ok) return false;
    const body = (await res.json()) as { aiEnabled?: unknown };
    return body?.aiEnabled === true;
  } catch {
    return false;
  }
}

/** POST /api/question */
export async function fetchQuestion(
  theme: ThemeId,
  history: readonly HistoryItem[],
  signal?: AbortSignal,
): Promise<Question> {
  const data = await postJson<Partial<Question>>(
    "/api/question",
    { theme, history: cleanHistory(history) },
    signal,
  );
  if (!isNonEmptyString(data.axis) || !isNonEmptyString(data.a) || !isNonEmptyString(data.b)) {
    throw new ApiError({ code: "AI_BAD_RESPONSE", message: TEXT.defaultError });
  }
  return { axis: data.axis, a: data.a, b: data.b };
}

/** POST /api/summary */
export async function fetchSummary(
  theme: ThemeId,
  history: readonly HistoryItem[],
  signal?: AbortSignal,
): Promise<string> {
  const data = await postJson<{ summary?: unknown }>(
    "/api/summary",
    { theme, history: cleanHistory(history) },
    signal,
  );
  if (!isNonEmptyString(data.summary)) {
    throw new ApiError({ code: "AI_BAD_RESPONSE", message: TEXT.defaultError });
  }
  return data.summary.trim();
}
