/** Types shared between the Notes API (server) and the Notes UI (client). */
export type NoteImportanceKey = "MUST_MEMORIZE" | "IMPORTANT" | "UNDERSTAND";
export type NoteOriginKey = "IMPORTED" | "USER";
export type NoteFlagStatusKey = "UNRESOLVED" | "MISSING" | "CORRECTED" | "INFO";
export type NoteSort = "order" | "newest" | "oldest" | "title";

export const TITLE_MAX = 160;
export const CONTENT_MAX = 50000;
export const SOURCE_MAX = 300;

export interface NoteSummary {
  id: string; origin: NoteOriginKey; title: string; excerpt: string; importance: NoteImportanceKey | null;
  source: string | null; subjectId: string | null; topicId: string | null; subtopicId: string | null;
  topicTitle: string | null; subtopicTitle: string | null; createdAt: string; updatedAt: string;
}
export interface Note extends Omit<NoteSummary, "excerpt"> { content: string; contentType: "MARKDOWN" | "PLAIN"; order: number }

export interface FlagInfo { id: string; listNo: number | null; status: NoteFlagStatusKey; text: string; resolution: string | null; source: string | null }
export interface SubtopicNotes { id: string; title: string; notes: Note[]; flags: FlagInfo[] }
export interface TopicReader { id: string; title: string; source: string | null; subjectId: string; subtopics: SubtopicNotes[] }

export interface TreeTopic { id: string; title: string; noteCount: number; flagCount: number; personalCount: number }
export interface TreeSubject { id: string; name: string; color: string; icon: string; noteCount: number; personalCount: number; topics: TreeTopic[] }
export interface NotesTree { subjects: TreeSubject[]; personalWithoutSubject: number; totalImported: number; totalPersonal: number }

export interface NoteInput { title: string; content: string; subjectId: string | null; topicId: string | null; importance: NoteImportanceKey | null }
export type ApiError = { error: string };
