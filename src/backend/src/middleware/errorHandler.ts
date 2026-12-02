import type { ErrorRequestHandler, RequestHandler } from "express";
import { ApiError } from "../errors.js";
import { logger } from "../logger.js";

/** Unknown /api/* route. */
export const apiNotFound: RequestHandler = (_req, _res, next) => {
  next(new ApiError("NOT_FOUND"));
};

function hasType(err: unknown): err is { type: string } {
  return typeof err === "object" && err !== null && typeof (err as { type?: unknown }).type === "string";
}

/** Convert body-parser errors to API errors. */
function normalize(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  if (hasType(err)) {
    if (err.type === "entity.too.large") return new ApiError("PAYLOAD_TOO_LARGE", { reason: err.type });
    if (
      err.type === "entity.parse.failed" ||
      err.type === "encoding.unsupported" ||
      err.type === "charset.unsupported" ||
      err.type === "request.aborted"
    ) {
      return new ApiError("INVALID_INPUT", { reason: err.type });
    }
  }
  return new ApiError("INTERNAL_ERROR", { reason: err instanceof Error ? err.name : "non_error_thrown" });
}

/** Final error handler: consistent body, no stack traces or internal details to clients. */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const apiErr = normalize(err);
  const meta = { method: req.method, path: req.originalUrl.split("?")[0], status: apiErr.status, code: apiErr.code, reason: apiErr.reason };
  if (apiErr.status >= 500) {
    logger.error("request_failed", apiErr.code === "INTERNAL_ERROR" && err instanceof Error ? { ...meta, stack: err.stack } : meta);
  } else {
    logger.warn("request_rejected", meta);
  }
  if (res.headersSent) return;
  if (apiErr.retryAfter !== undefined) res.set("Retry-After", String(apiErr.retryAfter));
  res.set("Cache-Control", "no-store");
  res.status(apiErr.status).json(apiErr.toBody());
};
