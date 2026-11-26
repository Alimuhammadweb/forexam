import { pct } from "@/lib/utils";
import type { Attempt, ProgressData } from "@/lib/storage";
import type { SubjectInfo } from "@/lib/types";

export interface Overall {
  answered: number; correct: number; incorrect: number; accuracy: number | null;
  studySeconds: number; completed: number; attempts: number;
}

export function overallStats(p: ProgressData): Overall {
  let answered = 0, correct = 0, studySeconds = 0;
  for (const a of p.attempts) {
    studySeconds += a.durationSeconds;
    for (const it of a.items) if (it.correct !== null) { answered++; if (it.correct) correct++; }
  }
  return {
    answered, correct, incorrect: answered - correct, accuracy: answered ? pct(correct, answered) : null,
    studySeconds, completed: Object.keys(p.completed).length, attempts: p.attempts.length,
  };
}

export interface SubjectStats { completed: number; answered: number; correct: number; accuracy: number | null; progress: number }

export function subjectStats(p: ProgressData, s: SubjectInfo): SubjectStats {
  const completed = Object.values(p.completed).filter((c) => c.subjectId === s.id).length;
  let answered = 0, correct = 0;
  for (const a of p.attempts) {
    if (a.subjectId !== s.id) continue;
    for (const it of a.items) if (it.correct !== null) { answered++; if (it.correct) correct++; }
  }
  return { completed, answered, correct, accuracy: answered ? pct(correct, answered) : null, progress: pct(completed, s.questionCount) };
}

export interface TopicStats { topicId: string; topicName: string; subjectId: string; subjectName: string; answered: number; correct: number; accuracy: number }

export function topicStats(p: ProgressData): TopicStats[] {
  const map = new Map<string, TopicStats>();
  for (const a of p.attempts) {
    for (const it of a.items) {
      if (it.correct === null) continue;
      const cur = map.get(it.topicId) ?? { topicId: it.topicId, topicName: it.topicName, subjectId: a.subjectId, subjectName: a.subjectName, answered: 0, correct: 0, accuracy: 0 };
      cur.answered++;
      if (it.correct) cur.correct++;
      map.set(it.topicId, cur);
    }
  }
  return [...map.values()].map((t) => ({ ...t, accuracy: pct(t.correct, t.answered) })).sort((a, b) => a.accuracy - b.accuracy);
}

export const attemptAccuracy = (a: Attempt) => pct(a.correct, a.total);
