import { getTheme } from "../data/themes";
import type { HistoryItem, ThemeId } from "../types";

const AXIS_SEPARATOR = " 대 ";
const LEADS = ["이번 선택에서는", "또", "그리고", "한편", "이 밖에도"] as const;

interface AxisTally {
  axis: string;
  aCount: number;
  bCount: number;
  lastChosenText: string;
}

/** "안정 대 변화" → ["안정", "변화"]. 형식이 다르면 null */
export function splitAxis(axis: string): [string, string] | null {
  const parts = axis.split(AXIS_SEPARATOR).map((p) => p.trim());
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  return [parts[0], parts[1]];
}

function tallyByAxis(history: readonly HistoryItem[]): AxisTally[] {
  const map = new Map<string, AxisTally>();
  for (const item of history) {
    const key = item.axis.trim();
    const tally = map.get(key) ?? { axis: key, aCount: 0, bCount: 0, lastChosenText: "" };
    if (item.choice === "a") tally.aCount += 1;
    else tally.bCount += 1;
    tally.lastChosenText = item.choice === "a" ? item.a : item.b;
    map.set(key, tally);
  }
  return [...map.values()];
}

function sentenceFor(tally: AxisTally, index: number): string {
  const lead = LEADS[Math.min(index, LEADS.length - 1)];
  const sides = splitAxis(tally.axis);
  if (!sides) {
    return `${lead} '${tally.axis}' 질문에서 "${tally.lastChosenText}" 쪽에 마음이 간 편으로 보입니다.`;
  }
  const [left, right] = sides;
  if (tally.aCount === tally.bCount) {
    return `${lead} '${left}'와(과) '${right}' 사이에서 어느 한쪽에 치우치지 않고 고른 편으로 보입니다.`;
  }
  const [picked, other] = tally.aCount > tally.bCount ? [left, right] : [right, left];
  return `${lead} '${other}'보다 '${picked}' 쪽을 고른 편으로 보입니다.`;
}

/**
 * 오프라인(예시 모드) 또는 AI 요약 실패 시 쓰는 로컬 요약.
 * 축별로 고른 쪽을 모아 템플릿 문장을 만든다 (단정 표현 금지).
 */
export function localSummary(theme: ThemeId, history: readonly HistoryItem[]): string {
  const label = getTheme(theme).label;
  if (history.length === 0) {
    return `'${label}' 테마에서 아직 고른 질문이 없어 요약할 내용이 없습니다.`;
  }
  const sentences = tallyByAxis(history).map(sentenceFor);
  const closing = `${history.length}번의 선택만으로 본 경향이니, 가볍게 참고해 주세요.`;
  return [`'${label}' 테마에서의 선택을 돌아보면 이렇습니다.`, ...sentences, closing].join(" ");
}
