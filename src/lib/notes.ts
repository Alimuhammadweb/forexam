"use client";
import { useSyncExternalStore } from "react";

/**
 * Personal study notes, stored only in this browser (localStorage). No accounts, no server.
 *
 *  - Data is validated on every read, so edited or corrupted storage can never crash the page.
 *  - If stored data cannot be fully read, the original text is copied to a backup key before it can
 *    be overwritten, so nothing is silently lost.
 *  - Every mutation re-reads the latest stored value first (other tabs may have changed it).
 *  - `version` makes later migrations (tags, pinning, ...) easy to add.
 */
export const NOTES_KEY = "uniprep:notes:v1";
export const NOTES_BACKUP_KEY = "uniprep:notes:v1:backup";
export const TITLE_MAX = 120;
export const CONTENT_MAX = 20000;

export interface Note {
  id: string;
  title: string;
  content: string;
  /** Optional link to a subject of the question bank (SubjectInfo.id). */
  subjectId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NotesData { version: 1; notes: Note[] }
export interface NotesState { notes: Note[]; /** true when some stored data was unreadable (a backup was kept) */ recovered: boolean }
export type NoteInput = { title: string; content: string; subjectId: string | null };
export type NoteResult = { ok: true; note: Note } | { ok: false; error: string };

const EMPTY_STATE: NotesState = { notes: [], recovered: false };

/* ---------- validation ---------- */
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const isDate = (v: unknown): v is string => isStr(v) && !Number.isNaN(Date.parse(v));

export function isNote(v: unknown): v is Note {
  return (
    isObj(v) && isStr(v.id) && v.id.length > 0 && isStr(v.title) && isStr(v.content) &&
    (v.subjectId === null || isStr(v.subjectId)) && isDate(v.createdAt) && isDate(v.updatedAt)
  );
}

export function parseNotes(raw: string | null): { state: NotesState; damaged: boolean } {
  if (!raw) return { state: EMPTY_STATE, damaged: false };
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return { state: { notes: [], recovered: true }, damaged: true }; }
  if (!isObj(json) || !Array.isArray(json.notes)) return { state: { notes: [], recovered: true }, damaged: true };
  const seen = new Set<string>();
  const notes: Note[] = [];
  let dropped = 0;
  for (const n of json.notes) {
    if (isNote(n) && !seen.has(n.id)) {
      seen.add(n.id);
      notes.push({ id: n.id, title: n.title, content: n.content, subjectId: n.subjectId, createdAt: n.createdAt, updatedAt: n.updatedAt });
    } else dropped++;
  }
  return { state: { notes, recovered: dropped > 0 }, damaged: dropped > 0 };
}

/* ---------- external store ---------- */
let cache: { raw: string | null; state: NotesState } | null = null;
const listeners = new Set<() => void>();

function backup(raw: string) {
  try {
    if (window.localStorage.getItem(NOTES_BACKUP_KEY) !== raw) window.localStorage.setItem(NOTES_BACKUP_KEY, raw);
  } catch { /* storage unavailable: nothing more we can do */ }
}

function read(): NotesState {
  if (typeof window === "undefined") return EMPTY_STATE;
  let raw: string | null;
  try { raw = window.localStorage.getItem(NOTES_KEY); } catch { return cache?.state ?? EMPTY_STATE; }
  if (cache && cache.raw === raw) return cache.state;
  const { state, damaged } = parseNotes(raw);
  if (damaged && raw) backup(raw);
  cache = { raw, state };
  return state;
}

function write(notes: Note[]): boolean {
  try {
    const data: NotesData = { version: 1, notes };
    const raw = JSON.stringify(data);
    window.localStorage.setItem(NOTES_KEY, raw);
    cache = { raw, state: { notes, recovered: false } };
    listeners.forEach((l) => l());
    return true;
  } catch {
    return false;
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => { if (e.key === NOTES_KEY || e.key === null) cb(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(cb); window.removeEventListener("storage", onStorage); };
}

export function useNotes(): NotesState {
  return useSyncExternalStore(subscribe, read, () => EMPTY_STATE);
}

/* ---------- mutations ---------- */
export function newNoteId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const STORAGE_ERROR = "Qaydni saqlab bo‘lmadi. Brauzer xotirasi to‘lgan yoki ruxsat berilmagan bo‘lishi mumkin.";

export function validateInput(input: NoteInput): string | null {
  if (!input.title.trim() && !input.content.trim()) return "Sarlavha yoki matn kiriting.";
  if (input.title.length > TITLE_MAX) return `Sarlavha ${TITLE_MAX} belgidan oshmasligi kerak.`;
  if (input.content.length > CONTENT_MAX) return `Matn ${CONTENT_MAX} belgidan oshmasligi kerak.`;
  return null;
}

export function createNote(input: NoteInput): NoteResult {
  const problem = validateInput(input);
  if (problem) return { ok: false, error: problem };
  const now = new Date().toISOString();
  const note: Note = { id: newNoteId(), title: input.title.trim(), content: input.content, subjectId: input.subjectId, createdAt: now, updatedAt: now };
  return write([note, ...read().notes]) ? { ok: true, note } : { ok: false, error: STORAGE_ERROR };
}

export function updateNote(id: string, input: NoteInput): NoteResult {
  const problem = validateInput(input);
  if (problem) return { ok: false, error: problem };
  const current = read().notes;
  const existing = current.find((n) => n.id === id);
  if (!existing) return { ok: false, error: "Bu qayd topilmadi. U boshqa oynada o‘chirilgan bo‘lishi mumkin." };
  const title = input.title.trim();
  const changed = existing.title !== title || existing.content !== input.content || existing.subjectId !== input.subjectId;
  if (!changed) return { ok: true, note: existing };
  const note: Note = { ...existing, title, content: input.content, subjectId: input.subjectId, updatedAt: new Date().toISOString() };
  return write(current.map((n) => (n.id === id ? note : n))) ? { ok: true, note } : { ok: false, error: STORAGE_ERROR };
}

export function deleteNote(id: string): boolean {
  const current = read().notes;
  if (!current.some((n) => n.id === id)) return true;
  return write(current.filter((n) => n.id !== id));
}

/* ---------- search & sort ---------- */
/** Lower-case, unify the different Uzbek apostrophes (o‘, o’, oʻ, o') and collapse whitespace. */
export function normalizeText(s: string): string {
  return s.toLowerCase().replace(/[\u02bb\u02bc\u2018\u2019\u0060\u00b4]/g, "'").replace(/\s+/g, " ").trim();
}

export function searchNotes(notes: Note[], query: string): Note[] {
  const tokens = normalizeText(query).split(" ").filter(Boolean);
  if (tokens.length === 0) return notes;
  return notes.filter((n) => {
    const hay = normalizeText(`${n.title}\n${n.content}`);
    return tokens.every((t) => hay.includes(t));
  });
}

export type NoteSort = "newest" | "oldest";

export function sortNotes(notes: Note[], sort: NoteSort): Note[] {
  const dir = sort === "newest" ? -1 : 1;
  return [...notes].sort((a, b) => {
    const d = Date.parse(a.createdAt) - Date.parse(b.createdAt);
    return d !== 0 ? d * dir : a.id.localeCompare(b.id) * dir;
  });
}
