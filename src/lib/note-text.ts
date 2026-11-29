/**
 * Text helpers shared by the importer, the API and the UI (no server-only / browser-only code here).
 */
import type { NoteImportanceKey } from "@/lib/note-types";

/** Lower-case, unify the different Uzbek apostrophes (oʻ o‘ o’ o' o`) and collapse whitespace. */
export function normalizeText(s: string): string {
  return s.toLowerCase().replace(/[\u02bb\u02bc\u2018\u2019\u0060\u00b4]/g, "'").replace(/\s+/g, " ").trim();
}

/** Value stored in Note.searchText. */
export function makeSearchText(title: string, content: string): string {
  return normalizeText(`${title}\n${content}`);
}

/** Search tokens: every token must occur in searchText. */
export function searchTokens(query: string): string[] {
  return normalizeText(query).split(" ").filter(Boolean).slice(0, 8);
}

/** Plain-text excerpt of Markdown for list cards. */
export function excerpt(markdown: string, max = 170): string {
  const t = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^\s*\|?[\s:|-]{3,}\|?\s*$/gm, " ")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "• ")
    .replace(/\\([\\`*_{}[\]()#+\-.!|<>])/g, "$1")
    .replace(/\*\*|__|`|\|/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return t.length > max ? `${t.slice(0, max).trimEnd()}…` : t;
}

export const IMPORTANCE_ORDER: NoteImportanceKey[] = ["MUST_MEMORIZE", "IMPORTANT", "UNDERSTAND"];
export const IMPORTANCE_LABEL: Record<NoteImportanceKey, string> = {
  MUST_MEMORIZE: "MUST MEMORIZE", IMPORTANT: "IMPORTANT", UNDERSTAND: "UNDERSTAND",
};
/** Short Uzbek explanation shown next to the original labels. */
export const IMPORTANCE_HINT: Record<NoteImportanceKey, string> = {
  MUST_MEMORIZE: "Aynan yodlash kerak: sanalar, taʼriflar, raqamlar, sintaksis",
  IMPORTANT: "Mavzuni tushunish uchun muhim maʼlumot",
  UNDERSTAND: "Yodlash shart emas — mohiyatini tushunish kerak",
};
