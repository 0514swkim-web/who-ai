import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { fetchAiEnabled, fetchQuestion, fetchSummary, isAbortError, toErrorInfo } from "../lib/api";
import { createInitialState, gameReducer, type GameAction } from "../state/gameReducer";
import type { Choice, GameState, ThemeId } from "../types";

export interface GameActions {
  selectTheme: (theme: ThemeId) => void;
  choose: (choice: Choice) => void;
  showResult: () => void;
  retryQuestion: () => void;
  retrySummary: () => void;
  restart: () => void;
}

export interface UseGameResult {
  state: GameState;
  /** health 확인 전에 테마를 누른 경우, 확인이 끝날 때까지 대기 중인 테마 */
  pendingTheme: ThemeId | null;
  actions: GameActions;
}

/**
 * 게임 상태(useReducer) + 부수 효과(API 호출).
 * reducer는 순수하게 두고, 액션 적용 후의 다음 상태를 보고 필요한 요청을 보낸다.
 */
export function useGame(): UseGameResult {
  const [state, dispatch] = useReducer(gameReducer, undefined, () => createInitialState());
  const [pendingTheme, setPendingTheme] = useState<ThemeId | null>(null);
  const stateRef = useRef(state);
  const questionAbort = useRef<AbortController | null>(null);
  const summaryAbort = useRef<AbortController | null>(null);
  const healthPromise = useRef<Promise<boolean> | null>(null);
  const pendingRef = useRef<ThemeId | null>(null);

  /** dispatch + 다음 상태를 동기적으로 계산해 반환 */
  const apply = useCallback((action: GameAction): GameState => {
    const next = gameReducer(stateRef.current, action);
    stateRef.current = next;
    dispatch(action);
    return next;
  }, []);

  const abortAll = useCallback(() => {
    questionAbort.current?.abort();
    summaryAbort.current?.abort();
    questionAbort.current = null;
    summaryAbort.current = null;
  }, []);

  const loadQuestion = useCallback(
    async (s: GameState) => {
      if (s.mode !== "ai" || !s.theme) return;
      questionAbort.current?.abort();
      const controller = new AbortController();
      questionAbort.current = controller;
      try {
        const question = await fetchQuestion(s.theme, s.history, controller.signal);
        if (!controller.signal.aborted) apply({ type: "QUESTION_LOADED", question });
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err)) return;
        apply({ type: "QUESTION_FAILED", error: toErrorInfo(err) });
      }
    },
    [apply],
  );

  const loadSummary = useCallback(
    async (s: GameState) => {
      if (s.mode !== "ai" || !s.theme) return;
      summaryAbort.current?.abort();
      const controller = new AbortController();
      summaryAbort.current = controller;
      try {
        const summary = await fetchSummary(s.theme, s.history, controller.signal);
        if (!controller.signal.aborted) apply({ type: "SUMMARY_LOADED", summary, source: "ai" });
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err)) return;
        apply({ type: "SUMMARY_FAILED", error: toErrorInfo(err) });
      }
    },
    [apply],
  );

  /** 액션 적용 후 다음 상태에 따라 필요한 요청을 시작 */
  const runEffects = useCallback(
    (prev: GameState, next: GameState) => {
      if (next.phase === "result" && prev.phase !== "result") {
        questionAbort.current?.abort(); // 진행 중 질문 요청 취소
      }
      if (next.questionStatus === "loading" && next !== prev) void loadQuestion(next);
      if (next.summaryStatus === "loading" && prev.summaryStatus !== "loading") void loadSummary(next);
    },
    [loadQuestion, loadSummary],
  );

  const act = useCallback(
    (action: GameAction) => {
      const prev = stateRef.current;
      const next = apply(action);
      runEffects(prev, next);
    },
    [apply, runEffects],
  );

  // 세션 시작 시 1회 health 확인
  useEffect(() => {
    const p = fetchAiEnabled();
    healthPromise.current = p;
    let cancelled = false;
    void p.then((aiEnabled) => {
      if (!cancelled) apply({ type: "HEALTH_RESOLVED", aiEnabled });
    });
    return () => {
      cancelled = true;
      abortAll();
    };
  }, [apply, abortAll]);

  const selectTheme = useCallback(
    (theme: ThemeId) => {
      if (stateRef.current.mode !== null) {
        act({ type: "SELECT_THEME", theme });
        return;
      }
      // health 응답 전 클릭 → 대기 후 마지막으로 누른 테마로 진행
      const alreadyWaiting = pendingRef.current !== null;
      pendingRef.current = theme;
      setPendingTheme(theme);
      if (alreadyWaiting) return;
      void healthPromise.current?.then(() => {
        const chosen = pendingRef.current;
        pendingRef.current = null;
        setPendingTheme(null);
        if (chosen) act({ type: "SELECT_THEME", theme: chosen });
      });
    },
    [act],
  );

  const actions: GameActions = {
    selectTheme,
    choose: useCallback((choice: Choice) => act({ type: "CHOOSE", choice }), [act]),
    showResult: useCallback(() => act({ type: "SHOW_RESULT" }), [act]),
    retryQuestion: useCallback(() => act({ type: "QUESTION_LOADING" }), [act]),
    retrySummary: useCallback(() => act({ type: "SUMMARY_LOADING" }), [act]),
    restart: useCallback(() => {
      abortAll();
      act({ type: "RESTART" });
    }, [act, abortAll]),
  };

  return { state, pendingTheme, actions };
}
