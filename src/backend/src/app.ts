import fs from "node:fs";
import path from "node:path";
import express, { type Express, type RequestHandler } from "express";
import type { AiService } from "./claude.js";
import { logger } from "./logger.js";
import { apiNotFound, errorHandler } from "./middleware/errorHandler.js";
import { createAiRateLimiter } from "./middleware/rateLimit.js";
import { securityHeaders } from "./middleware/security.js";
import { aiRouter } from "./routes/ai.js";
import { healthRouter } from "./routes/health.js";

export interface AppOptions {
  /** null = AI disabled (no API key). */
  ai: AiService | null;
  /** Absolute path of the frontend build to serve, or null. */
  staticDir?: string | null;
  staticRequired?: boolean;
  trustProxy?: number | false;
  /** Override the rate limiter (tests). */
  rateLimiter?: RequestHandler;
}

/** Access log: method, path, status, duration. Never bodies. */
const accessLog: RequestHandler = (req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    logger.info("request", { method: req.method, path: req.baseUrl + req.path, status: res.statusCode, ms: Date.now() - start });
  });
  next();
};

export function createApp(opts: AppOptions): Express {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", opts.trustProxy ?? false);

  app.use(securityHeaders);

  const api = express.Router();
  api.use(accessLog);
  api.use(express.json({ limit: "10kb", strict: true }));
  api.use(healthRouter(opts.ai !== null));
  api.use(aiRouter(opts.ai, opts.rateLimiter ?? createAiRateLimiter()));
  api.use(apiNotFound);
  app.use("/api", api);

  // Production: serve the Vite build (single container / single port).
  const dir = opts.staticDir ?? null;
  const indexHtml = dir ? path.join(dir, "index.html") : null;
  if (dir && indexHtml && fs.existsSync(indexHtml)) {
    app.use(express.static(dir, { index: "index.html", maxAge: "1h" }));
    // SPA fallback for non-API GET requests.
    app.use((req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      res.set("Cache-Control", "no-cache");
      res.sendFile(indexHtml);
    });
    logger.info("static_enabled", { dir });
  } else if (opts.staticRequired) {
    logger.warn("static_dir_missing", { dir });
  }

  app.use(errorHandler);
  return app;
}
