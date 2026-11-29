import { CONTENT_MAX, SOURCE_MAX, TITLE_MAX, type NoteImportanceKey, type NoteInput } from "@/lib/note-types";

const IMPORTANCE = ["MUST_MEMORIZE", "IMPORTANT", "UNDERSTAND"] as const;
export const isImportance = (v: unknown): v is NoteImportanceKey => typeof v === "string" && (IMPORTANCE as readonly string[]).includes(v);

/** Validates the body of POST/PATCH /api/notes. Returns a clean value or an Uzbek error message. */
export function parseNoteInput(body: unknown): { ok: true; value: NoteInput } | { ok: false; error: string } {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return { ok: false, error: "Noto‘g‘ri so‘rov." };
  const b = body as Record<string, unknown>;
  const title = typeof b.title === "string" ? b.title.trim() : "";
  const content = typeof b.content === "string" ? b.content : "";
  if (b.title !== undefined && typeof b.title !== "string") return { ok: false, error: "Sarlavha matn bo‘lishi kerak." };
  if (b.content !== undefined && typeof b.content !== "string") return { ok: false, error: "Matn noto‘g‘ri." };
  if (!title && !content.trim()) return { ok: false, error: "Sarlavha yoki matn kiriting." };
  if (title.length > TITLE_MAX) return { ok: false, error: `Sarlavha ${TITLE_MAX} belgidan oshmasligi kerak.` };
  if (content.length > CONTENT_MAX) return { ok: false, error: `Matn ${CONTENT_MAX} belgidan oshmasligi kerak.` };
  const id = (v: unknown) => (typeof v === "string" && v.length > 0 && v.length <= 200 ? v : null);
  if (b.importance != null && b.importance !== "" && !isImportance(b.importance)) return { ok: false, error: "Muhimlik darajasi noto‘g‘ri." };
  return { ok: true, value: { title, content, subjectId: id(b.subjectId), topicId: id(b.topicId), importance: isImportance(b.importance) ? b.importance : null } };
}

export interface LocalNoteInput { id: string; title: string; content: string; subjectId: string | null; createdAt: string; updatedAt: string }
export const LOCAL_IMPORT_MAX = 500;

/** Validates notes coming from the old browser storage (uniprep:notes:v1). Invalid entries are skipped, not fatal. */
export function parseLocalNotes(body: unknown): { notes: LocalNoteInput[]; skipped: number } | null {
  const list = (body as { notes?: unknown } | null)?.notes;
  if (!Array.isArray(list) || list.length > LOCAL_IMPORT_MAX) return null;
  const notes: LocalNoteInput[] = []; const seen = new Set<string>(); let skipped = 0;
  for (const n of list) {
    const o = n as Record<string, unknown>;
    const ok = typeof n === "object" && n !== null && typeof o.id === "string" && o.id.length > 0 && o.id.length <= 120 && typeof o.title === "string" && typeof o.content === "string"
      && o.title.length <= TITLE_MAX && o.content.length <= CONTENT_MAX && (o.title.trim() || o.content.trim()) && !seen.has(o.id as string)
      && typeof o.createdAt === "string" && !Number.isNaN(Date.parse(o.createdAt)) && typeof o.updatedAt === "string" && !Number.isNaN(Date.parse(o.updatedAt));
    if (!ok) { skipped++; continue; }
    seen.add(o.id as string);
    notes.push({ id: o.id as string, title: (o.title as string).trim(), content: o.content as string, subjectId: typeof o.subjectId === "string" ? o.subjectId : null, createdAt: o.createdAt as string, updatedAt: o.updatedAt as string });
  }
  return { notes, skipped };
}
export { SOURCE_MAX };
