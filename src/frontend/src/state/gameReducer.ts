import { MAX_ROUNDS_AI } from "../constants";
import { FALLBACK_QUESTIONS } from "../data/fallbackQuestions";
import { localSummary } from "../lib/localSummary";
import type { ApiErrorInfo, Choice, GameMode, GameState, Question, ThemeId } from "../types";

/** 03_db_schema.md "상태 전이" 의 액션 */
export type GameAction =
  | { type: "HEALTH_RESOLVED"; aiEnabled: boolean }
  | { type: "SELECT_THEME"; theme: ThemeId }
  | { type: "QUESTION_LOADING" }
  | { type: "QUESTION_LOADED"; question: Question }
  | { type: "QUESTION_FAILED"; error: ApiErrorInfo }
  | { type: "CHOOSE"; choice: Choice }
  | { type: "SHOW_RESULT" }
  | { type: "SUMMARY_LOADING" }
  | { type: "SUMMARY_LOADED"; summary: string; source: "ai" | "local" }
  | { type: "SUMMARY_FAILED"; error: ApiErrorInfo }
  | { type: "RESTART" };

export const OFFLINE_ROUNDS = 3;

export function maxRoundsFor(mode: GameMode | null): number {
  return mode === "ai" ? MAX_ROUNDS_AI : OFFLINE_ROUNDS;
}

export function createInitialState(mode: GameMode | null = null): GameState {
  return {
    mode,
    phase: "select",
    theme: null,
    maxRounds: maxRoundsFor(mode),
    current: null,
    history: [],
    questionStatus: "idle",
    questionError: null,
    summary: null,
    summarySource: null,
    summaryStatus: "idle",
    summaryError: null,
  };
}

/** 오프라인 모드에서 history 길이에 맞는 예시 질문 */
function fallbackAt(theme: ThemeId, index: number): Question | null {
  return FALLBACK_QUESTIONS[theme][index] ?? null;
}

/** 결과 화면으로 전환. 오프라인이면 로컬 요약까지 즉시 채운다 */
function toResult(state: GameState): GameState {
  if (!state.theme || state.history.length === 0) return state;
  const base: GameState = {
    ...state,
    phase: "result",
    current: null,
    questionStatus: "idle",
    questionError: null,
    summaryError: null,
  };
  if (state.mode === "ai") {
    return { ...base, summary: null, summarySource: null, summaryStatus: "loading" };
  }
  return {
    ...base,
    summary: localSummary(state.theme, state.history),
    summarySource: "local",
    summaryStatus: "idle",
  };
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case "HEALTH_RESOLVED": {
      // 모드는 세션 시작 시 1회만 결정 (게임 도중 전환 없음)
      if (state.mode !== null) return state;
      const mode: GameMode = action.aiEnabled ? "ai" : "offline";
      return { ...state, mode, maxRounds: maxRoundsFor(mode) };
    }

    case "SELECT_THEME": {
      if (state.mode === null || state.phase !== "select") return state;
      const fresh = createInitialState(state.mode);
      if (state.mode === "offline") {
        return { ...fresh, phase: "playing", theme: action.theme, current: fallbackAt(action.theme, 0) };
      }
      return { ...fresh, phase: "playing", theme: action.theme, questionStatus: "loading" };
    }

    case "QUESTION_LOADING":
      if (state.phase !== "playing") return state;
      return { ...state, current: null, questionStatus: "loading", questionError: null };

    case "QUESTION_LOADED":
      if (state.phase !== "playing") return state; // 늦게 도착한 응답 무시
      return { ...state, current: action.question, questionStatus: "idle", questionError: null };

    case "QUESTION_FAILED":
      if (state.phase !== "playing") return state;
      return { ...state, current: null, questionStatus: "error", questionError: action.error };

    case "CHOOSE": {
      if (state.phase !== "playing" || !state.current || !state.theme) return state;
      if (state.questionStatus === "loading") return state; // 중복 선택 방지
      const history = [...state.history, { ...state.current, choice: action.choice }];
      const next: GameState = { ...state, history };
      if (history.length >= state.maxRounds) return toResult(next);
      if (state.mode === "offline") {
        const q = fallbackAt(state.theme, history.length);
        return q ? { ...next, current: q } : toResult(next);
      }
      return { ...next, current: null, questionStatus: "loading", questionError: null };
    }

    case "SHOW_RESULT":
      if (state.phase !== "playing") return state;
      return toResult(state);

    case "SUMMARY_LOADING":
      if (state.phase !== "result") return state;
      // 다시 시도 중에도 이전에 보이던 로컬 요약은 유지
      return { ...state, summaryStatus: "loading", summaryError: null };

    case "SUMMARY_LOADED":
      if (state.phase !== "result") return state;
      return {
        ...state,
        summary: action.summary,
        summarySource: action.source,
        summaryStatus: "idle",
        summaryError: null,
      };

    case "SUMMARY_FAILED":
      if (state.phase !== "result" || !state.theme) return state;
      // 실패해도 결과 화면은 항상 무언가를 보여준다 → 로컬 요약으로 대체
      return {
        ...state,
        summary: localSummary(state.theme, state.history),
        summarySource: "local",
        summaryStatus: "error",
        summaryError: action.error,
      };

    case "RESTART":
      return createInitialState(state.mode);

    default:
      return state;
  }
}

/** 파생 값 (03_db_schema.md) */
export function currentRound(state: GameState): number {
  return Math.min(state.history.length + 1, state.maxRounds);
}

export function canShowResult(state: GameState): boolean {
  return state.phase === "playing" && state.history.length >= 1;
}
