import type { Theme, ThemeId } from "../types";

/** 01_architecture.md "테마별 가치 축 확정안" — 백엔드 prompts/themes.json과 같은 값 */
export const THEMES: readonly Theme[] = [
  {
    id: "housing",
    label: "주거",
    emoji: "🏠",
    description: "어디서, 누구와, 어떻게 살고 싶을까?",
    axes: ["안정 대 변화", "독립 대 관계", "편리 대 자연"],
  },
  {
    id: "work",
    label: "일과 직업",
    emoji: "💼",
    description: "알바, 팀플, 진로 앞에서의 나",
    axes: ["안정 대 도전", "성취 대 여유", "자율 대 협력"],
  },
  {
    id: "relationships",
    label: "인간관계",
    emoji: "🤝",
    description: "친구, 동기와 함께할 때의 선택",
    axes: ["솔직 대 배려", "넓은 관계 대 깊은 관계", "개인 시간 대 함께하는 시간"],
  },
  {
    id: "leisure",
    label: "여가",
    emoji: "🎈",
    description: "쉬는 날, 나는 무엇을 할까?",
    axes: ["휴식 대 자극", "혼자 대 함께", "계획 대 즉흥"],
  },
  {
    id: "consumption",
    label: "소비",
    emoji: "🛍️",
    description: "알바비가 들어왔을 때의 나",
    axes: ["절약 대 즐거움", "실용 대 개성", "가격 대 가치"],
  },
];

export const THEME_IDS: readonly ThemeId[] = THEMES.map((t) => t.id);

export function getTheme(id: ThemeId): Theme {
  const theme = THEMES.find((t) => t.id === id);
  if (!theme) throw new Error(`Unknown theme: ${id}`);
  return theme;
}
