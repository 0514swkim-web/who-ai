/**
 * Pure helpers for interpreting Claude output and enforcing the
 * "same axis at most 3 times in a row" rule. No I/O here — unit tested.
 */
import { aiQuestionSchema, aiSummarySchema, type HistoryItem, type Question } from "./schemas.js";

/** Maximum consecutive rounds allowed on the same axis (지시문 규칙 4). */
export const MAX_SAME_AXIS_RUN = 3;

export type ParseResult<T> = { ok: true; value: T } | { ok: false; reason: string };

/**
 * Return the first balanced `{ ... }` block in `text` (string-aware, so braces
 * inside JSON strings don't confuse it), or null if none is found.
 */
export function extractJsonObject(text: string): string | null {
  let start = text.indexOf("{");
  while (start !== -1) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) return text.slice(start, i + 1);
      }
    }
    // Unbalanced from this start; try the next "{".
    start = text.indexOf("{", start + 1);
  }
  return null;
}

/**
 * Canonical form of an axis name so that whitespace differences and reversed
 * order ("변화 대 안정" vs "안정 대 변화") count as the same axis.
 */
export function normalizeAxis(axis: string): string {
  const collapsed = axis.trim().replace(/\s+/g, " ");
  const parts = collapsed.split(/\s*대\s*/).filter(Boolean);
  if (parts.length === 2) return [...parts].sort().join(" 대 ");
  return collapsed;
}

/** The axis at the end of history and how many times in a row it was asked. */
export function trailingAxisRun(history: readonly Pick<HistoryItem, "axis">[]): {
  axis: string | null;
  count: number;
} {
  const last = history[history.length - 1];
  if (!last) return { axis: null, count: 0 };
  const key = normalizeAxis(last.axis);
  let count = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    const item = history[i];
    if (!item || normalizeAxis(item.axis) !== key) break;
    count++;
  }
  return { axis: last.axis.trim(), count };
}

/**
 * The axis that must NOT be used for the next question, or null.
 * If the same axis was already asked MAX_SAME_AXIS_RUN times in a row, a 4th is forbidden.
 */
export function bannedAxis(history: readonly Pick<HistoryItem, "axis">[]): string | null {
  const run = trailingAxisRun(history);
  return run.axis !== null && run.count >= MAX_SAME_AXIS_RUN ? run.axis : null;
}

/** Parse and validate a question from raw model text. */
export function parseQuestion(
  text: string,
  history: readonly Pick<HistoryItem, "axis">[] = [],
): ParseResult<Question> {
  const json = extractJsonObject(text);
  if (json === null) return { ok: false, reason: "no_json_object" };

  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { ok: false, reason: "invalid_json" };
  }

  const parsed = aiQuestionSchema.safeParse(data);
  if (!parsed.success) return { ok: false, reason: "schema_mismatch" };

  const banned = bannedAxis(history);
  if (banned !== null && normalizeAxis(parsed.data.axis) === normalizeAxis(banned)) {
    return { ok: false, reason: "axis_repeated" };
  }
  return { ok: true, value: parsed.data };
}

/** Validate a plain-text summary (trimmed, 1..1000 chars). */
export function parseSummary(text: string): ParseResult<string> {
  const parsed = aiSummarySchema.safeParse(text);
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, reason: "summary_invalid" };
}
