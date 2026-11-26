"use client";
import { useSyncExternalStore } from "react";
import type { AnswerResult, DifficultyFilter, PublicQuestion } from "@/lib/types";

export const STORAGE_KEY = "uniprep:progress:v1";
const MAX_ATTEMPTS = 200;

export interface AttemptItem { questionId: string; topicId: string; topicName: string; correct: boolean | null }

export interface Attempt {
  id: string;
  kind: "quiz" | "exam";
  subjectId: string;
  subjectName: string;
  topicId: string | null;
  topicName: string | null;
  title: string;
  difficulty: DifficultyFilter | null;
  total: number;
  correct: number;
  incorrect: number;
  skipped: number;
  durationSeconds: number;
  finishedAt: string;
  items: AttemptItem[];
}

export interface ActiveQuiz {
  subjectId: string;
  subjectName: string;
  topicId: string | null;
  topicName: string | null;
  difficulty: DifficultyFilter;
  timed: boolean;
  questions: PublicQuestion[];
  selected: Record<string, string>;
  results: Record<string, AnswerResult>;
  index: number;
  elapsedSeconds: number;
  startedAt: string;
}

export interface CompletedEntry { subjectId: string; topicId: string; correct: boolean; at: string }

export interface ProgressData {
  version: 1;
  attempts: Attempt[];
  completed: Record<string, CompletedEntry>;
  activeQuiz: ActiveQuiz | null;
}

const EMPTY: ProgressData = { version: 1, attempts: [], completed: {}, activeQuiz: null };

/* ---------- validation (storage may be edited or corrupted) ---------- */
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function isAttemptItem(v: unknown): v is AttemptItem {
  return isObj(v) && isStr(v.questionId) && isStr(v.topicId) && isStr(v.topicName) && (typeof v.correct === "boolean" || v.correct === null);
}
function isAttempt(v: unknown): v is Attempt {
  return (
    isObj(v) && isStr(v.id) && (v.kind === "quiz" || v.kind === "exam") && isStr(v.subjectId) && isStr(v.subjectName) &&
    isStr(v.title) && isNum(v.total) && isNum(v.correct) && isNum(v.incorrect) && isNum(v.skipped) &&
    isNum(v.durationSeconds) && isStr(v.finishedAt) && Array.isArray(v.items) && v.items.every(isAttemptItem)
  );
}
function isPublicQuestion(v: unknown): v is PublicQuestion {
  return (
    isObj(v) && isStr(v.id) && isStr(v.text) && isStr(v.topicId) && isStr(v.subjectId) && isStr(v.topicName) &&
    Array.isArray(v.options) && v.options.length > 0 && v.options.every((o) => isObj(o) && isStr(o.id) && isStr(o.text))
  );
}
function isActiveQuiz(v: unknown): v is ActiveQuiz {
  return (
    isObj(v) && isStr(v.subjectId) && isStr(v.subjectName) && isStr(v.startedAt) && typeof v.timed === "boolean" &&
    isNum(v.index) && isNum(v.elapsedSeconds) && isStr(v.difficulty) && isObj(v.selected) && isObj(v.results) &&
    Array.isArray(v.questions) && v.questions.length > 0 && v.questions.every(isPublicQuestion) &&
    v.index >= 0 && v.index < v.questions.length
  );
}

export function parseProgress(raw: string | null): ProgressData {
  if (!raw) return EMPTY;
  try {
    const json: unknown = JSON.parse(raw);
    if (!isObj(json)) return EMPTY;
    const attempts = Array.isArray(json.attempts) ? json.attempts.filter(isAttempt) : [];
    const completed: Record<string, CompletedEntry> = {};
    if (isObj(json.completed)) {
      for (const [id, e] of Object.entries(json.completed)) {
        if (isObj(e) && isStr(e.subjectId) && isStr(e.topicId) && typeof e.correct === "boolean" && isStr(e.at)) {
          completed[id] = { subjectId: e.subjectId, topicId: e.topicId, correct: e.correct, at: e.at };
        }
      }
    }
    return { version: 1, attempts, completed, activeQuiz: isActiveQuiz(json.activeQuiz) ? json.activeQuiz : null };
  } catch {
    return EMPTY;
  }
}

/* ---------- external store ---------- */
let cache: { raw: string | null; data: ProgressData } | null = null;
const listeners = new Set<() => void>();

function read(): ProgressData {
  if (typeof window === "undefined") return EMPTY;
  let raw: string | null = null;
  try { raw = window.localStorage.getItem(STORAGE_KEY); } catch { return cache?.data ?? EMPTY; }
  if (cache && cache.raw === raw) return cache.data;
  cache = { raw, data: parseProgress(raw) };
  return cache.data;
}

function write(data: ProgressData) {
  let payload = data;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const raw = JSON.stringify(payload);
      window.localStorage.setItem(STORAGE_KEY, raw);
      cache = { raw, data: payload };
      break;
    } catch {
      // Quota or access error: drop oldest history and retry; finally keep in memory only.
      payload = { ...payload, attempts: payload.attempts.slice(0, Math.floor(payload.attempts.length / 2)) };
      cache = { raw: null, data: payload };
    }
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => { if (e.key === STORAGE_KEY || e.key === null) cb(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(cb); window.removeEventListener("storage", onStorage); };
}

export function useProgress(): ProgressData {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function useHydrated(): boolean {
  return useSyncExternalStore(() => () => {}, () => true, () => false);
}

/* ---------- mutations ---------- */
export function getProgress(): ProgressData { return read(); }

export function recordAttempt(attempt: Attempt) {
  const cur = read();
  const completed = { ...cur.completed };
  for (const it of attempt.items) {
    if (it.correct !== null) completed[it.questionId] = { subjectId: attempt.subjectId, topicId: it.topicId, correct: it.correct, at: attempt.finishedAt };
  }
  write({ ...cur, attempts: [attempt, ...cur.attempts].slice(0, MAX_ATTEMPTS), completed, activeQuiz: attempt.kind === "quiz" ? null : cur.activeQuiz });
}

export function saveActiveQuiz(quiz: ActiveQuiz | null) {
  write({ ...read(), activeQuiz: quiz });
}

export function resetProgress() {
  write({ ...EMPTY });
}

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
