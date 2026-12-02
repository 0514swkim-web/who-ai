import { Router, type RequestHandler } from "express";
import type { z } from "zod";
import type { AiService } from "../claude.js";
import { ApiError } from "../errors.js";
import { issuePaths, questionRequestSchema, summaryRequestSchema } from "../schemas.js";

function validate<S extends z.ZodType>(schema: S, body: unknown): z.infer<S> {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new ApiError("INVALID_INPUT", { details: issuePaths(parsed.error) });
  return parsed.data;
}

/**
 * POST /api/question and POST /api/summary.
 * `ai` is null when ANTHROPIC_API_KEY is not set -> 503 AI_DISABLED (after input validation).
 */
export function aiRouter(ai: AiService | null, limiter: RequestHandler): Router {
  const router = Router();

  router.post("/question", limiter, async (req, res) => {
    const { theme, history } = validate(questionRequestSchema, req.body);
    if (!ai) throw new ApiError("AI_DISABLED", { reason: "no_api_key" });
    const q = await ai.generateQuestion(theme, history);
    res.set("Cache-Control", "no-store");
    res.json({ axis: q.axis, a: q.a, b: q.b });
  });

  router.post("/summary", limiter, async (req, res) => {
    const { theme, history } = validate(summaryRequestSchema, req.body);
    if (!ai) throw new ApiError("AI_DISABLED", { reason: "no_api_key" });
    const summary = await ai.generateSummary(theme, history);
    res.set("Cache-Control", "no-store");
    res.json({ summary });
  });

  return router;
}
