/** 화면 문자열·설정 상수 */
export const MAX_ROUNDS_AI = 10;
export const REQUEST_TIMEOUT_MS = 25_000;
export const HEALTH_TIMEOUT_MS = 5_000;

export const TEXT = {
  appName: "Who.ai",
  tagline: "고르다 보면 보이는 나의 가치관",
  intro: "테마를 하나 고르면 A와 B 중 하나를 고르는 질문이 이어져요. 정답은 없으니 마음 가는 쪽을 골라 주세요.",
  chooseTheme: "어떤 테마로 시작할까요?",
  checkingServer: "AI 연결 확인 중…",
  offlineBadge: "예시 질문 모드",
  aiBadge: "AI 질문 모드",
  round: (n: number, max: number) => `${n} / ${max}`,
  roundLabel: (n: number, max: number) => `${max}라운드 중 ${n}라운드`,
  vs: "VS",
  showResult: "결과 보기",
  showResultHint: "한 번 이상 고르면 결과를 볼 수 있어요",
  backToThemes: "테마 다시 고르기",
  loadingQuestion: "AI가 다음 질문을 만들고 있어요…",
  loadingSummary: "AI가 선택 기록을 정리하고 있어요…",
  retry: "다시 시도",
  resultTitle: "나의 선택 돌아보기",
  summaryHeading: "요약",
  aiSummaryLabel: "AI 요약",
  localSummaryLabel: "간단 요약",
  summaryFailedNote: "AI 요약을 불러오지 못해 간단 요약을 대신 보여드려요.",
  historyHeading: "선택 기록",
  picked: "고른 쪽",
  disclaimer: "자신을 돌아보는 게임이며, 검증된 성격 검사가 아닙니다.",
  restart: "다시 하기",
  defaultError: "잠시 후 다시 시도해 주세요.",
  timeoutError: "AI 응답이 늦거나 실패했습니다. 다시 시도해 주세요.",
  aiDisabledHint: "지금은 AI를 사용할 수 없습니다.",
} as const;
