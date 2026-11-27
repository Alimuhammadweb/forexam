/** Shared Uzbek (Latin) labels used across several screens. */
import type { DifficultyFilter, DifficultyKey } from "@/lib/types";

export const DIFFICULTY_LABEL: Record<DifficultyKey, string> = { easy: "Oson", medium: "O‘rta", hard: "Qiyin" };
export const DIFFICULTY_FILTER_LABEL: Record<DifficultyFilter, string> = { all: "Barchasi", ...DIFFICULTY_LABEL };

/** Original difficulty labels of the question bank (kept in `sourceLevel`). */
export const SOURCE_LEVEL_LABEL: Record<string, string> = {
  easy: "Oson", medium: "O‘rta", hard: "Qiyin", expert: "Ekspert", final_exam: "Yakuniy imtihon",
};
