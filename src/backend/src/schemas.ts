import { z } from "zod";

export const THEME_IDS = ["housing", "work", "relationships", "leisure", "consumption"] as const;
export const themeSchema = z.enum(THEME_IDS);
export type ThemeId = z.infer<typeof themeSchema>;

const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);

/** One past round sent by the client. Unknown fields are stripped (zod default). */
export const historyItemSchema = z.object({
  axis: trimmed(1, 30),
  a: trimmed(1, 120),
  b: trimmed(1, 120),
  choice: z.enum(["a", "b"]),
});
export type HistoryItem = z.infer<typeof historyItemSchema>;

/** POST /api/question — history length 0..19 */
export const questionRequestSchema = z.object({
  theme: themeSchema,
  history: z.array(historyItemSchema).max(19),
});
export type QuestionRequest = z.infer<typeof questionRequestSchema>;

/** POST /api/summary — history length 1..20 */
export const summaryRequestSchema = z.object({
  theme: themeSchema,
  history: z.array(historyItemSchema).min(1).max(20),
});
export type SummaryRequest = z.infer<typeof summaryRequestSchema>;

/** AI output for a question: axis 1..30, a/b 1..120, a !== b. */
export const aiQuestionSchema = z
  .object({
    axis: trimmed(1, 30),
    a: trimmed(1, 120),
    b: trimmed(1, 120),
  })
  .refine((q) => q.a !== q.b, { message: "a and b must differ", path: ["b"] });
export type Question = z.infer<typeof aiQuestionSchema>;

/** AI output for a summary: trimmed 1..1000 chars. */
export const aiSummarySchema = trimmed(1, 1000);

/** Field paths of zod issues, e.g. ["history.0.choice"]. */
export function issuePaths(error: z.ZodError): string[] {
  const paths = error.issues.map((i) => (i.path.length ? i.path.join(".") : "(root)"));
  return [...new Set(paths)].slice(0, 20);
}
