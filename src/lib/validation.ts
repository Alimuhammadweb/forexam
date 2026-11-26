import type { AnswerSubmission } from "@/lib/types";

export function parseSubmissions(value: unknown): AnswerSubmission[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 200) return null;
  const out: AnswerSubmission[] = [];
  for (const v of value) {
    if (typeof v !== "object" || v === null) return null;
    const { questionId, optionId } = v as Record<string, unknown>;
    if (typeof questionId !== "string" || !(typeof optionId === "string" || optionId === null)) return null;
    out.push({ questionId, optionId });
  }
  return out;
}
