import { Router } from "express";

/** GET /api/health — reports key presence only; never calls Claude. */
export function healthRouter(aiEnabled: boolean): Router {
  const router = Router();
  router.get("/health", (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({ ok: true, aiEnabled });
  });
  return router;
}
