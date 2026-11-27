import "server-only";
import { Difficulty, type Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { shuffle } from "@/lib/utils";
import type {
  AnswerResult, AnswerSubmission, DifficultyCounts, DifficultyFilter, DifficultyKey, PublicQuestion, SubjectInfo, TopicInfo,
} from "@/lib/types";

/**
 * Questions that belong to an exam (examId set) are reserved for Exam Mode and must never show up
 * in ordinary topic quizzes. Every quiz query goes through this filter.
 */
const QUIZ_POOL = { examId: null } as const;

const toKey = (d: Difficulty): DifficultyKey => d.toLowerCase() as DifficultyKey;
const emptyCounts = (): DifficultyCounts => ({ easy: 0, medium: 0, hard: 0, total: 0 });

export async function getCatalog(): Promise<SubjectInfo[]> {
  const db = getDb();
  const [subjects, grouped, examGroups, subjectTotals] = await Promise.all([
    db.subject.findMany({
      orderBy: { order: "asc" },
      include: { topics: { orderBy: { order: "asc" } }, exams: { orderBy: { title: "asc" } } },
    }),
    db.question.groupBy({ by: ["topicId", "difficulty"], where: QUIZ_POOL, _count: { _all: true } }),
    db.question.groupBy({ by: ["examId"], where: { examId: { not: null } }, _count: { _all: true } }),
    db.question.groupBy({ by: ["subjectId"], _count: { _all: true } }),
  ]);

  const byTopic = new Map<string, DifficultyCounts>();
  for (const g of grouped) {
    const c = byTopic.get(g.topicId) ?? emptyCounts();
    c[toKey(g.difficulty)] += g._count._all;
    c.total += g._count._all;
    byTopic.set(g.topicId, c);
  }
  const examCount = new Map(examGroups.map((g) => [g.examId as string, g._count._all]));
  const totalBySubject = new Map(subjectTotals.map((g) => [g.subjectId, g._count._all]));

  return subjects.map((s) => {
    const topics: TopicInfo[] = s.topics.map((t) => ({
      id: t.id, slug: t.slug, name: t.name, counts: byTopic.get(t.id) ?? emptyCounts(),
    }));
    const counts = topics.reduce((acc, t) => {
      acc.easy += t.counts.easy; acc.medium += t.counts.medium; acc.hard += t.counts.hard; acc.total += t.counts.total;
      return acc;
    }, emptyCounts());
    return {
      id: s.id, slug: s.slug, name: s.name, description: s.description, icon: s.icon, color: s.color,
      questionCount: totalBySubject.get(s.id) ?? 0, counts, topics,
      exams: s.exams.map((e) => ({
        id: e.id, title: e.title, description: e.description, durationMinutes: e.durationMinutes,
        questionCount: examCount.get(e.id) ?? 0,
      })),
    };
  });
}

export async function getTopics(subjectId?: string) {
  const topics = await getDb().topic.findMany({
    where: subjectId ? { subjectId } : undefined,
    orderBy: [{ subjectId: "asc" }, { order: "asc" }],
    select: { id: true, slug: true, name: true, subjectId: true, _count: { select: { questions: { where: QUIZ_POOL } } } },
  });
  return topics.map((t) => ({ id: t.id, slug: t.slug, name: t.name, subjectId: t.subjectId, questionCount: t._count.questions }));
}

type QuestionRow = {
  id: string; text: string; difficulty: Difficulty; subjectId: string; topicId: string;
  code: string | null; sourceLevel: string | null;
  topic: { name: string }; options: { id: string; text: string }[];
};

/** Strips everything that could reveal the answer and shuffles option order. */
function toPublic(q: QuestionRow): PublicQuestion {
  return {
    id: q.id, text: q.text, difficulty: toKey(q.difficulty), subjectId: q.subjectId, topicId: q.topicId,
    code: q.code, sourceLevel: q.sourceLevel, topicName: q.topic.name, options: shuffle(q.options.map((o) => ({ id: o.id, text: o.text }))),
  };
}

const publicSelect = {
  id: true, text: true, difficulty: true, subjectId: true, topicId: true, code: true, sourceLevel: true,
  topic: { select: { name: true } },
  options: { select: { id: true, text: true }, orderBy: { order: "asc" as const } },
};

export async function getQuizQuestions(params: {
  subjectId?: string; topicId?: string; difficulty: DifficultyFilter; count: number;
}): Promise<PublicQuestion[]> {
  const db = getDb();
  const ids = await db.question.findMany({
    where: {
      ...QUIZ_POOL,
      ...(params.topicId ? { topicId: params.topicId } : {}),
      ...(params.subjectId ? { subjectId: params.subjectId } : {}),
      ...(params.difficulty !== "all" ? { difficulty: params.difficulty.toUpperCase() as Difficulty } : {}),
    },
    select: { id: true },
  });
  const chosen = shuffle(ids.map((i) => i.id)).slice(0, params.count);
  if (chosen.length === 0) return [];
  const rows = await db.question.findMany({ where: { id: { in: chosen } }, select: publicSelect });
  const order = new Map(chosen.map((id, i) => [id, i]));
  return rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)).map(toPublic);
}

/**
 * Server-side answer validation. Option ids must belong to the question, otherwise the answer
 * counts as unanswered. `scope` limits which questions may be graded, so the quiz endpoint can
 * never be used to read answers of exam-pool questions.
 */
async function gradeSubmissions(submissions: AnswerSubmission[], scope: Prisma.QuestionWhereInput): Promise<AnswerResult[]> {
  const rows = await getDb().question.findMany({
    where: { AND: [scope, { id: { in: submissions.map((s) => s.questionId) } }] },
    select: { id: true, explanation: true, discrepancyNote: true, options: { select: { id: true, isCorrect: true } } },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const results: AnswerResult[] = [];
  for (const s of submissions) {
    const q = byId.get(s.questionId);
    const correct = q?.options.find((o) => o.isCorrect);
    if (!q || !correct) continue;
    const valid = s.optionId !== null && q.options.some((o) => o.id === s.optionId);
    results.push({
      questionId: q.id, selectedOptionId: valid ? s.optionId : null, correctOptionId: correct.id,
      isCorrect: valid && s.optionId === correct.id, explanation: q.explanation, discrepancyNote: q.discrepancyNote,
    });
  }
  return results;
}

/** Ordinary quiz answers: only quiz-pool questions are accepted. */
export function checkAnswers(submissions: AnswerSubmission[]): Promise<AnswerResult[]> {
  return gradeSubmissions(submissions, QUIZ_POOL);
}

export async function getExamQuestions(examId: string, count?: number) {
  const db = getDb();
  const exam = await db.exam.findUnique({ where: { id: examId }, select: { id: true, title: true, durationMinutes: true, subjectId: true } });
  if (!exam) return null;
  const ids = await db.question.findMany({ where: { examId }, select: { id: true } });
  const pool = shuffle(ids.map((i) => i.id));
  const chosen = count && count > 0 ? pool.slice(0, count) : pool;
  const rows = chosen.length ? await db.question.findMany({ where: { id: { in: chosen } }, select: publicSelect }) : [];
  const order = new Map(chosen.map((id, i) => [id, i]));
  const questions = rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)).map(toPublic);
  return { exam, questions };
}

/** Grades an exam. Only questions that belong to this exam are accepted. */
export async function gradeExam(examId: string, submissions: AnswerSubmission[]): Promise<AnswerResult[] | null> {
  const results = await gradeSubmissions(submissions, { examId });
  return results.length === 0 ? null : results;
}
