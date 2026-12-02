# 03. DB 스키마 — Who.ai

## 데이터베이스: 없음

기획안 6-1에 따라 **데이터베이스, 회원가입/로그인, 선택 기록 저장을 만들지 않는다.**
- 서버는 무상태(stateless): 매 요청에 필요한 기록(`history`)을 클라이언트가 보낸다.
- 게임 상태는 브라우저 메모리(React state)에만 존재하며, 새로고침/탭 종료 시 사라진다.
- `localStorage`·쿠키·세션 저장도 사용하지 않는다.
- 서버 로그에도 선택 기록 내용을 남기지 않는다.

따라서 ERD, 테이블, 인덱스는 없다. 아래는 프론트엔드 클라이언트 상태 모델이다(`src/frontend/src/types.ts`). 백엔드는 `Theme`/`HistoryItem`에 해당하는 타입을 zod 스키마에서 추론해 별도로 둔다.

## 클라이언트 상태 모델 (TypeScript)

```ts
/** 테마 식별자 — API의 theme 화이트리스트와 동일 */
export type ThemeId = "housing" | "work" | "relationships" | "leisure" | "consumption";

/** 테마 메타 정보 (data/themes.ts 상수) */
export interface Theme {
  id: ThemeId;
  label: string;      // "주거", "일과 직업", "인간관계", "여가", "소비"
  description: string; // 테마 선택 카드의 한 줄 설명
  axes: string[];     // 가치 축, 예: ["안정 대 변화", "독립 대 관계", "편리 대 자연"]
}

/** 질문 1개 — /api/question 응답, 예시 질문 데이터와 동일한 모양 */
export interface Question {
  axis: string; // "X 대 Y"
  a: string;
  b: string;
}

/** 선택 기록 1건 — /api/question, /api/summary 요청의 history 원소 */
export interface HistoryItem extends Question {
  choice: "a" | "b";
}

/** 게임 진행 모드 — 세션 시작 시 /api/health 결과로 1회 결정 */
export type GameMode = "ai" | "offline";

/** 화면 단계 */
export type Phase = "select" | "playing" | "result";

/** API 에러 (화면 표시용) */
export interface ApiErrorInfo {
  code: string;    // 02_api_spec.md 에러 코드, 네트워크/타임아웃은 "AI_UPSTREAM_ERROR"
  message: string;
}

/** 전체 게임 상태 (useGame 훅의 useReducer state) */
export interface GameState {
  mode: GameMode | null;          // null = health 확인 중
  phase: Phase;
  theme: ThemeId | null;
  maxRounds: number;              // ai: 10, offline: 3
  current: Question | null;       // 지금 보여주는 질문 (로딩 중이면 null)
  history: HistoryItem[];         // 선택 순서대로
  questionStatus: "idle" | "loading" | "error";
  questionError: ApiErrorInfo | null;
  summary: string | null;         // AI 요약 또는 로컬 요약
  summarySource: "ai" | "local" | null;
  summaryStatus: "idle" | "loading" | "error";
  summaryError: ApiErrorInfo | null;
}
```

## 파생 값 (상태에 저장하지 않음)
| 값 | 계산 |
|----|------|
| 현재 라운드 | `history.length + 1` |
| "결과 보기" 활성 | `history.length >= 1` |
| 자동 결과 이동 | `history.length >= maxRounds` |
| 오프라인 다음 질문 | `fallbackQuestions[theme][history.length]` |

## 상태 전이 (reducer 액션)
| 액션 | 효과 |
|------|------|
| `HEALTH_RESOLVED(aiEnabled)` | `mode` 설정, `maxRounds` 설정 (ai 10 / offline 3) |
| `SELECT_THEME(theme)` | `phase="playing"`, history 초기화, 첫 질문 로드 (ai: 요청 / offline: 예시 0번) |
| `QUESTION_LOADING` / `QUESTION_LOADED(q)` / `QUESTION_FAILED(err)` | `questionStatus`, `current`, `questionError` 갱신 |
| `CHOOSE(choice)` | `current`+`choice`를 history에 추가 → 라운드 끝이면 `SHOW_RESULT`, 아니면 다음 질문 로드 |
| `SHOW_RESULT` | `phase="result"`, 진행 중 질문 요청 abort, 요약 로드 (ai: `/api/summary` / offline: 로컬 요약) |
| `SUMMARY_LOADED(text, source)` / `SUMMARY_FAILED(err)` | 요약 실패 시 `summary`에 로컬 요약, `summarySource="local"`, `summaryError` 설정 |
| `RESTART` | `mode`만 유지하고 초기 상태로 (`phase="select"`) |
