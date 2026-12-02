/** 테마 식별자 — API의 theme 화이트리스트와 동일 */
export type ThemeId = "housing" | "work" | "relationships" | "leisure" | "consumption";

/** 테마 메타 정보 (data/themes.ts 상수) */
export interface Theme {
  id: ThemeId;
  label: string;
  description: string;
  emoji: string;
  axes: string[];
}

/** 질문 1개 — /api/question 응답, 예시 질문 데이터와 동일한 모양 */
export interface Question {
  axis: string;
  a: string;
  b: string;
}

export type Choice = "a" | "b";

/** 선택 기록 1건 — /api/question, /api/summary 요청의 history 원소 */
export interface HistoryItem extends Question {
  choice: Choice;
}

/** 게임 진행 모드 — 세션 시작 시 /api/health 결과로 1회 결정 */
export type GameMode = "ai" | "offline";

/** 화면 단계 */
export type Phase = "select" | "playing" | "result";

/** API 에러 (화면 표시용) */
export interface ApiErrorInfo {
  code: string;
  message: string;
}

export type AsyncStatus = "idle" | "loading" | "error";

/** 전체 게임 상태 (useGame 훅의 useReducer state) */
export interface GameState {
  mode: GameMode | null; // null = health 확인 중
  phase: Phase;
  theme: ThemeId | null;
  maxRounds: number; // ai: 10, offline: 3
  current: Question | null; // 지금 보여주는 질문 (로딩 중이면 null)
  history: HistoryItem[];
  questionStatus: AsyncStatus;
  questionError: ApiErrorInfo | null;
  summary: string | null;
  summarySource: "ai" | "local" | null;
  summaryStatus: AsyncStatus;
  summaryError: ApiErrorInfo | null;
}
