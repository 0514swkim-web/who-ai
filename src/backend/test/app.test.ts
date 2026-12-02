import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { AiService } from "../src/claude.js";
import { ApiError } from "../src/errors.js";
import { createAiRateLimiter } from "../src/middleware/rateLimit.js";
import { buildQuestionMessage, loadPrompts } from "../src/prompts.js";

async function listen(app: ReturnType<typeof createApp>): Promise<{ server: Server; base: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      const { port } = server.address() as AddressInfo;
      resolve({ server, base: `http://127.0.0.1:${port}` });
    });
  });
}

const post = (base: string, path: string, body: unknown) =>
  fetch(base + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

interface ErrBody {
  error: { code: string; message: string; details?: string[] };
}
const err = async (res: Response) => ((await res.json()) as ErrBody).error;

const item = { axis: "독립 대 관계", a: "혼자 산다", b: "친구와 산다", choice: "a" };

describe("app without API key", () => {
  let server: Server;
  let base: string;
  beforeAll(async () => ({ server, base } = await listen(createApp({ ai: null }))));
  afterAll(() => server.close());

  it("health reports aiEnabled=false with security headers", async () => {
    const res = await fetch(`${base}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, aiEnabled: false });
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-powered-by")).toBeNull();
  });

  it("validates before reporting AI_DISABLED", async () => {
    const bad = await post(base, "/api/question", { theme: "school", history: [] });
    expect(bad.status).toBe(400);
    const badErr = await err(bad);
    expect(badErr.code).toBe("INVALID_INPUT");
    expect(badErr.details).toContain("theme");

    const ok = await post(base, "/api/question", { theme: "housing", history: [] });
    expect(ok.status).toBe(503);
    expect((await err(ok)).code).toBe("AI_DISABLED");
  });

  it("rejects malformed JSON, oversized bodies, history limits and unknown routes", async () => {
    expect((await post(base, "/api/question", "{bad")).status).toBe(400);
    const big = { theme: "housing", history: [], pad: "x".repeat(11 * 1024) };
    const tooLarge = await post(base, "/api/question", big);
    expect(tooLarge.status).toBe(413);
    expect((await err(tooLarge)).code).toBe("PAYLOAD_TOO_LARGE");
    expect((await post(base, "/api/question", { theme: "housing", history: Array(20).fill(item) })).status).toBe(400);
    expect((await post(base, "/api/summary", { theme: "housing", history: [] })).status).toBe(400);
    const typo = await post(base, "/api/summary", { theme: "housing", history: [{ ...item, choice: "c" }] });
    expect((await err(typo)).details).toEqual(["history.0.choice"]);
    const nf = await fetch(`${base}/api/nope`);
    expect(nf.status).toBe(404);
    expect((await err(nf)).code).toBe("NOT_FOUND");
  });
});

describe("app with a fake AI", () => {
  let server: Server;
  let base: string;
  const ai: AiService = {
    generateQuestion: async (_t, history) => {
      if (history.length === 5) throw new ApiError("AI_BAD_RESPONSE", { reason: "test" });
      return { axis: "편리 대 자연", a: "역 앞", b: "공원 앞" };
    },
    generateSummary: async () => "혼자만의 공간을 중시하는 편으로 보인다.",
  };
  beforeAll(async () => ({ server, base } = await listen(createApp({ ai, rateLimiter: createAiRateLimiter(3) }))));
  afterAll(() => server.close());

  it("returns question/summary, maps AI errors, and rate-limits with Retry-After", async () => {
    const q = await post(base, "/api/question", { theme: "housing", history: [], extra: 1 });
    expect(await q.json()).toEqual({ axis: "편리 대 자연", a: "역 앞", b: "공원 앞" });
    const s = await post(base, "/api/summary", { theme: "housing", history: [item] });
    expect(await s.json()).toEqual({ summary: "혼자만의 공간을 중시하는 편으로 보인다." });
    const bad = await post(base, "/api/question", { theme: "housing", history: Array(5).fill(item) });
    expect(bad.status).toBe(502);
    expect((await err(bad)).code).toBe("AI_BAD_RESPONSE");
    const limited = await post(base, "/api/question", { theme: "housing", history: [] });
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await fetch(`${base}/api/health`)).status).toBe(200);
  });
});

describe("prompts", () => {
  it("loads prompt files and adds the banned-axis note after 3 repeats", () => {
    const p = loadPrompts();
    expect(p.system).toContain("가치관 밸런스 게임의 질문 출제자");
    expect(p.themes.consumption.axes).toHaveLength(3);
    const h = Array(3).fill({ ...item, axis: "안정 대 변화" });
    expect(buildQuestionMessage(p.themes.housing, h)).toContain("직전 축 '안정 대 변화'");
    expect(buildQuestionMessage(p.themes.housing, [])).not.toContain("[주의]");
  });
});
