import { describe, expect, it } from "vitest";
import {
  bannedAxis,
  extractJsonObject,
  normalizeAxis,
  parseQuestion,
  parseSummary,
  trailingAxisRun,
} from "../src/parse.js";

const ax = (...axes: string[]) => axes.map((axis) => ({ axis }));

describe("extractJsonObject", () => {
  it("returns plain JSON as-is", () => {
    expect(extractJsonObject('{"axis":"x","a":"1","b":"2"}')).toBe('{"axis":"x","a":"1","b":"2"}');
  });

  it("extracts JSON surrounded by prose and code fences", () => {
    const text = '다음 질문입니다:\n```json\n{"axis": "안정 대 변화", "a": "A", "b": "B"}\n```\n끝';
    expect(extractJsonObject(text)).toBe('{"axis": "안정 대 변화", "a": "A", "b": "B"}');
  });

  it("ignores braces inside strings", () => {
    const text = '{"axis":"x","a":"중괄호 } 포함","b":"이스케이프 \\" {"}';
    expect(JSON.parse(extractJsonObject(text) ?? "null")).toEqual({ axis: "x", a: "중괄호 } 포함", b: '이스케이프 " {' });
  });

  it("returns null when there is no complete object", () => {
    expect(extractJsonObject("JSON 없음")).toBeNull();
    expect(extractJsonObject('{"axis": "잘림"')).toBeNull();
  });
});

describe("parseQuestion", () => {
  it("accepts a valid question and trims fields", () => {
    const r = parseQuestion('{"axis":" 편리 대 자연 ","a":" 역 앞 원룸 ","b":"공원 앞 원룸"}');
    expect(r).toEqual({ ok: true, value: { axis: "편리 대 자연", a: "역 앞 원룸", b: "공원 앞 원룸" } });
  });

  it("rejects invalid JSON, missing fields, too-long text and a === b", () => {
    expect(parseQuestion("{axis: x}")).toEqual({ ok: false, reason: "invalid_json" });
    expect(parseQuestion("텍스트만")).toEqual({ ok: false, reason: "no_json_object" });
    expect(parseQuestion('{"axis":"x","a":"1"}')).toMatchObject({ ok: false, reason: "schema_mismatch" });
    expect(parseQuestion(`{"axis":"${"가".repeat(31)}","a":"1","b":"2"}`)).toMatchObject({ ok: false });
    expect(parseQuestion(`{"axis":"x","a":"${"가".repeat(121)}","b":"2"}`)).toMatchObject({ ok: false });
    expect(parseQuestion('{"axis":"x","a":"같음","b":" 같음 "}')).toMatchObject({ ok: false, reason: "schema_mismatch" });
  });

  it("rejects a 4th consecutive question on the same axis", () => {
    const history = ax("독립 대 관계", "안정 대 변화", "안정 대 변화", "변화 대 안정");
    expect(parseQuestion('{"axis":"안정 대 변화","a":"1","b":"2"}', history)).toEqual({
      ok: false,
      reason: "axis_repeated",
    });
    expect(parseQuestion('{"axis":"편리 대 자연","a":"1","b":"2"}', history)).toMatchObject({ ok: true });
  });

  it("allows a 3rd consecutive question on the same axis", () => {
    const history = ax("안정 대 변화", "안정 대 변화");
    expect(parseQuestion('{"axis":"안정 대 변화","a":"1","b":"2"}', history)).toMatchObject({ ok: true });
  });
});

describe("axis run rule", () => {
  it("normalizes whitespace and order", () => {
    expect(normalizeAxis("  변화   대 안정 ")).toBe(normalizeAxis("안정 대 변화"));
    expect(normalizeAxis("단일축")).toBe("단일축");
  });

  it("counts the trailing run", () => {
    expect(trailingAxisRun([])).toEqual({ axis: null, count: 0 });
    expect(trailingAxisRun(ax("a 대 b", "c 대 d", "c 대 d"))).toEqual({ axis: "c 대 d", count: 2 });
  });

  it("bans an axis only after 3 in a row", () => {
    expect(bannedAxis(ax("c 대 d", "c 대 d"))).toBeNull();
    expect(bannedAxis(ax("c 대 d", "c 대 d", "c 대 d"))).toBe("c 대 d");
    expect(bannedAxis(ax("c 대 d", "c 대 d", "a 대 b"))).toBeNull();
  });
});

describe("parseSummary", () => {
  it("trims and accepts 1..1000 chars", () => {
    expect(parseSummary("  혼자만의 공간을 중시하는 편으로 보인다.  ")).toEqual({
      ok: true,
      value: "혼자만의 공간을 중시하는 편으로 보인다.",
    });
  });
  it("rejects empty or too long text", () => {
    expect(parseSummary("   ")).toMatchObject({ ok: false });
    expect(parseSummary("가".repeat(1001))).toMatchObject({ ok: false });
  });
});
