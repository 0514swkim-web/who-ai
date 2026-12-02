import { describe, expect, it } from "vitest";
import type { HistoryItem } from "../types";
import { localSummary, splitAxis } from "./localSummary";

const item = (axis: string, choice: "a" | "b"): HistoryItem => ({ axis, a: "가", b: "나", choice });

describe("splitAxis", () => {
  it("'X 대 Y' 형식을 나눈다", () => {
    expect(splitAxis("넓은 관계 대 깊은 관계")).toEqual(["넓은 관계", "깊은 관계"]);
    expect(splitAxis("이상한축")).toBeNull();
  });
});

describe("localSummary", () => {
  it("축별로 고른 쪽을 단정하지 않는 문장으로 만든다", () => {
    const text = localSummary("housing", [item("안정 대 변화", "a"), item("편리 대 자연", "b")]);
    expect(text).toContain("'주거'");
    expect(text).toContain("'변화'보다 '안정' 쪽을 고른 편으로 보입니다");
    expect(text).toContain("'편리'보다 '자연' 쪽을 고른 편으로 보입니다");
  });

  it("같은 축이 여러 번이면 다수 쪽, 동률이면 치우치지 않음", () => {
    const majority = localSummary("leisure", [item("혼자 대 함께", "b"), item("혼자 대 함께", "b"), item("혼자 대 함께", "a")]);
    expect(majority).toContain("'혼자'보다 '함께' 쪽");
    const tie = localSummary("leisure", [item("혼자 대 함께", "a"), item("혼자 대 함께", "b")]);
    expect(tie).toContain("치우치지 않고");
  });

  it("형식이 다른 축은 고른 선택지 텍스트로 설명", () => {
    expect(localSummary("work", [item("워라밸", "b")])).toContain('"나" 쪽');
  });
});
