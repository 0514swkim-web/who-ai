import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Backend package root (src/backend). Both `src/config.ts` (tsx) and
 * `dist/config.js` (built) sit one level below it, so this works in dev and prod.
 */
export const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const DEFAULT_MODEL = "claude-opus-5-5";

const EFFORT_LEVELS = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORT_LEVELS)[number];

export interface AppConfig {
  port: number;
  apiKey: string | null;
  aiEnabled: boolean;
  model: string;
  effort: Effort | null;
  /** Absolute path of the frontend build to serve, or null to disable static serving. */
  staticDir: string | null;
  /** When true, a missing staticDir is treated as a startup warning instead of silently skipped. */
  staticRequired: boolean;
  trustProxy: number | false;
}

function parsePort(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 && n < 65536 ? n : 8787;
}

function parseEffort(raw: string | undefined): Effort | null {
  const v = raw?.trim().toLowerCase();
  if (!v) return "low";
  if (v === "none") return null;
  return (EFFORT_LEVELS as readonly string[]).includes(v) ? (v as Effort) : "low";
}

function parseTrustProxy(raw: string | undefined): number | false {
  const n = Number(raw?.trim());
  return raw?.trim() && Number.isInteger(n) && n > 0 ? n : false;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const apiKey = env.ANTHROPIC_API_KEY?.trim() || null;
  const serveStatic = (env.SERVE_STATIC ?? "auto").trim().toLowerCase();
  const staticDir =
    serveStatic === "false"
      ? null
      : path.resolve(PACKAGE_ROOT, env.STATIC_DIR?.trim() || "../frontend/dist");

  return {
    port: parsePort(env.PORT),
    apiKey,
    aiEnabled: apiKey !== null,
    model: env.CLAUDE_MODEL?.trim() || DEFAULT_MODEL,
    effort: parseEffort(env.AI_EFFORT),
    staticDir,
    staticRequired: serveStatic === "true",
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
  };
}
