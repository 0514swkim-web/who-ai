import { describe, expect, it } from "vitest";
import { TEXT } from "../constants";
import { FALLBACK_QUESTIONS } from "../data/fallbackQuestions";
import type { GameState, Question } from "../types";
import { canShowResult, createInitialState, currentRound, gameReducer, type GameAction } from "./gameReducer";

const Q: Question = { axis: "안정 대 변화", a: "A안", b: "B안" };

function run(state: GameState, ...actions: GameAction[]): GameState {
  return actions.reduce(gameReducer, state);
}

describe("HEALTH_RESOLVED", () => {
  it("aiEnabled=true → ai 모드, 10라운드", () => {
    const s = run(createInitialState(), { type: "HEALTH_RESOLVED", aiEnabled: true });
    expect(s.mode).toBe("ai");
    expect(s.maxRounds).toBe(10);
  });

  it("aiEnabled=false → offline 모드, 3라운드, 이후 결과는 바뀌지 않음", () => {
    const s = run(
      createInitialState(),
      { type: "HEALTH_RESOLVED", aiEnabled: false },
      { type: "HEALTH_RESOLVED", aiEnabled: true },
    );
    expect(s.mode).toBe("offline");
    expect(s.maxRounds).toBe(3);
  });
});

describe("오프라인(예시) 모드", () => {
  const start = run(createInitialState("offline"), { type: "SELECT_THEME", theme: "housing" });

  it("테마 선택 시 첫 예시 질문을 바로 보여준다", () => {
    expect(start.phase).toBe("playing");
    expect(start.current).toEqual(FALLBACK_QUESTIONS.housing[0]);
    expect(start.questionStatus).toBe("idle");
    expect(currentRound(start)).toBe(1);
    expect(canShowResult(start)).toBe(false);
  });

  it("3문항을 고르면 자동으로 결과 + 로컬 요약", () => {
    const s = run(start, { type: "CHOOSE", choice: "a" }, { type: "CHOOSE", choice: "b" });
    expect(s.current).toEqual(FALLBACK_QUESTIONS.housing[2]);
    expect(currentRound(s)).toBe(3);
    expect(canShowResult(s)).toBe(true);

    const done = gameReducer(s, { type: "CHOOSE", choice: "a" });
    expect(done.phase).toBe("result");
    expect(done.history).toHaveLength(3);
    expect(done.history[1]).toEqual({ ...FALLBACK_QUESTIONS.housing[1], choice: "b" });
    expect(done.summarySource).toBe("local");
    expect(done.summary).toContain("편으로 보입니다");
  });

  it("결과 보기는 1회 이상 선택해야 동작한다", () => {
    expect(gameReducer(start, { type: "SHOW_RESULT" })).toBe(start);
    const s = run(start, { type: "CHOOSE", choice: "a" }, { type: "SHOW_RESULT" });
    expect(s.phase).toBe("result");
    expect(s.history).toHaveLength(1);
  });

  it("RESTART는 mode만 유지하고 초기화", () => {
    const s = run(start, { type: "CHOOSE", choice: "a" }, { type: "RESTART" });
    expect(s).toEqual(createInitialState("offline"));
  });
});

describe("AI 모드", () => {
  const start = run(createInitialState("ai"), { type: "SELECT_THEME", theme: "work" });

  it("테마 선택 시 질문 로딩 상태", () => {
    expect(start.questionStatus).toBe("loading");
    expect(start.current).toBeNull();
  });

  it("로딩 중에는 선택이 무시된다 (중복 선택 방지)", () => {
    const loaded = run(start, { type: "QUESTION_LOADED", question: Q }, { type: "CHOOSE", choice: "a" });
    expect(loaded.history).toHaveLength(1);
    expect(loaded.questionStatus).toBe("loading");
    expect(gameReducer(loaded, { type: "CHOOSE", choice: "b" })).toBe(loaded);
  });

  it("실패 → 다시 시도 → 성공", () => {
    const failed = gameReducer(start, {
      type: "QUESTION_FAILED",
      error: { code: "AI_UPSTREAM_ERROR", message: TEXT.timeoutError },
    });
    expect(failed.questionStatus).toBe("error");
    expect(failed.questionError?.code).toBe("AI_UPSTREAM_ERROR");
    const retry = gameReducer(failed, { type: "QUESTION_LOADING" });
    expect(retry.questionStatus).toBe("loading");
    expect(retry.questionError).toBeNull();
    expect(gameReducer(retry, { type: "QUESTION_LOADED", question: Q }).current).toEqual(Q);
  });

  it("10라운드 후 질문 요청 없이 결과(요약 로딩)로", () => {
    let s = start;
    for (let i = 0; i < 10; i++) {
      s = run(s, { type: "QUESTION_LOADED", question: { ...Q, a: `A${i}` } }, { type: "CHOOSE", choice: "a" });
    }
    expect(s.phase).toBe("result");
    expect(s.history).toHaveLength(10);
    expect(s.questionStatus).toBe("idle");
    expect(s.summaryStatus).toBe("loading");
  });

  it("결과 화면 이후 늦게 온 질문 응답은 무시", () => {
    const s = run(start, { type: "QUESTION_LOADED", question: Q }, { type: "CHOOSE", choice: "a" }, { type: "SHOW_RESULT" });
    expect(s.phase).toBe("result");
    expect(gameReducer(s, { type: "QUESTION_LOADED", question: Q })).toBe(s);
  });

  it("요약 실패 시 로컬 요약으로 대체 + 에러 유지, 다시 시도 후 AI 요약", () => {
    const result = run(start, { type: "QUESTION_LOADED", question: Q }, { type: "CHOOSE", choice: "b" }, { type: "SHOW_RESULT" });
    const failed = gameReducer(result, {
      type: "SUMMARY_FAILED",
      error: { code: "AI_DISABLED", message: "지금은 AI를 사용할 수 없습니다." },
    });
    expect(failed.summaryStatus).toBe("error");
    expect(failed.summarySource).toBe("local");
    expect(failed.summary).toContain("'안정'보다 '변화' 쪽");

    const ok = run(failed, { type: "SUMMARY_LOADING" }, { type: "SUMMARY_LOADED", summary: "AI 요약", source: "ai" });
    expect(ok.summary).toBe("AI 요약");
    expect(ok.summarySource).toBe("ai");
    expect(ok.summaryError).toBeNull();
  });
});
