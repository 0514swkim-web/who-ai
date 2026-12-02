import { afterEach, describe, expect, it, vi } from "vitest";
import { TEXT } from "../constants";
import { ApiError, fetchAiEnabled, fetchQuestion, parseErrorBody } from "./api";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => vi.unstubAllGlobals());

describe("parseErrorBody", () => {
  it("{error:{code,message}} 를 그대로 사용", async () => {
    const info = await parseErrorBody(json({ error: { code: "RATE_LIMITED", message: "요청이 많습니다." } }, 429));
    expect(info).toEqual({ code: "RATE_LIMITED", message: "요청이 많습니다." });
  });

  it("파싱 실패 시 기본 문구", async () => {
    const info = await parseErrorBody(new Response("<html>bad gateway</html>", { status: 502 }));
    expect(info.message).toBe(TEXT.defaultError);
  });
});

describe("fetchAiEnabled", () => {
  it("네트워크 실패는 false", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(fetchAiEnabled()).resolves.toBe(false);
  });

  it("aiEnabled=true 일 때만 true", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ ok: true, aiEnabled: true })));
    await expect(fetchAiEnabled()).resolves.toBe(true);
  });
});

describe("fetchQuestion", () => {
  it("history는 필드 4개만 보낸다", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ axis: "x 대 y", a: "1", b: "2" }));
    vi.stubGlobal("fetch", fetchMock);
    const extra = { axis: "a 대 b", a: "A", b: "B", choice: "a" as const, junk: 1 };
    await fetchQuestion("housing", [extra]);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body).toEqual({ theme: "housing", history: [{ axis: "a 대 b", a: "A", b: "B", choice: "a" }] });
  });

  it("에러 응답은 ApiError(message)로 던진다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(json({ error: { code: "AI_DISABLED", message: "지금은 AI를 사용할 수 없습니다." } }, 503)),
    );
    await expect(fetchQuestion("housing", [])).rejects.toMatchObject({ code: "AI_DISABLED" });
  });

  it("네트워크 오류는 AI_UPSTREAM_ERROR", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const err = await fetchQuestion("housing", []).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe("AI_UPSTREAM_ERROR");
  });
});
