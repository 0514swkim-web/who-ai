import path from "node:path";
import dotenv from "dotenv";
import { PACKAGE_ROOT, loadConfig } from "./config.js";

// Load src/backend/.env regardless of the current working directory.
// Existing environment variables (e.g. docker -e) take precedence.
dotenv.config({ path: path.join(PACKAGE_ROOT, ".env"), quiet: true });

const { createApp } = await import("./app.js");
const { ClaudeAiService } = await import("./claude.js");
const { loadPrompts } = await import("./prompts.js");
const { logger } = await import("./logger.js");

const config = loadConfig();
const prompts = loadPrompts();
const ai = config.aiEnabled ? new ClaudeAiService(config, prompts) : null;

const app = createApp({
  ai,
  staticDir: config.staticDir,
  staticRequired: config.staticRequired,
  trustProxy: config.trustProxy,
});

const server = app.listen(config.port, () => {
  // Never log the key itself.
  logger.info("server_started", {
    port: config.port,
    aiEnabled: config.aiEnabled,
    model: config.model,
    effort: config.effort ?? "none",
  });
});

function shutdown(signal: string): void {
  logger.info("server_stopping", { signal });
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5_000).unref();
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
