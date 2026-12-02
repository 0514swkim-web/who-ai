import type { Request, RequestHandler } from "express";
import { rateLimit, type RateLimitInfo } from "express-rate-limit";
import { ApiError } from "../errors.js";

export const RATE_LIMIT_WINDOW_MS = 60_000;
export const RATE_LIMIT_MAX = 30;

/**
 * One shared limiter instance for /api/question + /api/summary
 * (combined 30 req/min per IP). In-memory store is enough for class demo scale.
 */
export function createAiRateLimiter(limit: number = RATE_LIMIT_MAX): RequestHandler {
  return rateLimit({
    windowMs: RATE_LIMIT_WINDOW_MS,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (req, _res, next) => {
      const reset = (req as Request & { rateLimit?: RateLimitInfo }).rateLimit?.resetTime;
      const seconds = reset ? Math.max(1, Math.ceil((reset.getTime() - Date.now()) / 1000)) : 60;
      next(new ApiError("RATE_LIMITED", { retryAfter: seconds, reason: "local_rate_limit" }));
    },
  });
}
