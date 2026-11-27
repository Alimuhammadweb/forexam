/**
 * Converts the original question bank (prisma/source-question-bank/<SUBJECT>/<LEVEL>.json)
 * into the seed layout used by prisma/seed.ts:
 *
 *   prisma/data/_manifest.json
 *   prisma/data/<subject-slug>/subject.json
 *   prisma/data/<subject-slug>/exams.json
 *   prisma/data/<subject-slug>/topics/<topic-slug>.json
 *
 * Nothing is generated or rewritten: question text, options, correct answers, explanations,
 * code snippets and notes are copied verbatim. This script never touches a database.
 *
 *   npm run bank:build
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SRC = path.join(ROOT, "prisma", "source-question-bank");
const OUT = path.join(ROOT, "prisma", "data");
const LEVELS = ["EASY", "MEDIUM", "HARD", "EXPERT", "FINAL_EXAM"] as const;
type Level = (typeof LEVELS)[number];
const LETTERS = ["A", "B", "C", "D"] as const;

export interface RawQuestion {
  id: string; subject: string; topic: string; difficulty: string; language: string;
  question: string; code: string | null; options: Record<string, string>; correct_answer: string;
  explanation: string; source: { file: string; topic: string }; verification_status: string;
  supplementary: boolean; discrepancy_note?: string;
}

/** Source folder -> app subject. Display names are Uzbek; `sourceName` ties them to the raw data. */
export const SUBJECTS = [
  { dir: "HISTORY", sourceName: "History", id: "s-history", slug: "history", name: "Tarix", order: 1, icon: "landmark", color: "amber", description: "O‘zbekiston tarixi: qadimgi davlatlardan mustaqillikkacha" },
  { dir: "BUSINESS_COMMUNICATION", sourceName: "Business Communication Skills", id: "s-business-communication", slug: "business-communication", name: "Biznes kommunikatsiya ko‘nikmalari", order: 2, icon: "messages", color: "emerald", description: "Ish muloqoti, taqdimot va hujjatlar bilan ishlash" },
  { dir: "ARTIFICIAL_INTELLIGENCE", sourceName: "Artificial Intelligence", id: "s-artificial-intelligence", slug: "artificial-intelligence", name: "Sun’iy intellekt", order: 3, icon: "brain", color: "violet", description: "Generativ AI, prompt yozish va mas’uliyatli foydalanish" },
  { dir: "INTRODUCTION_TO_PROGRAMMING", sourceName: "Introduction to Programming (Python)", id: "s-introduction-to-programming", slug: "introduction-to-programming", name: "Dasturlashga kirish (Python)", order: 4, icon: "code", color: "blue", description: "Python asoslari: ma’lumot turlari, sikllar, funksiyalar va to‘plamlar" },
] as const;

const DB_DIFFICULTY: Record<string, "easy" | "medium" | "hard"> = { easy: "easy", medium: "medium", hard: "hard", expert: "hard", final_exam: "hard" };
const EXAM_MINUTES_PER_QUESTION = 2;
const EXAM_MIN_MINUTES = 10;

export function slugify(name: string): string {
  const s = name
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\u02bb\u02bc\u2018\u2019'`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s || "mavzu";
}

function main() {
  if (!existsSync(SRC)) throw new Error(`Source folder not found: ${SRC}`);
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  const allIds: string[] = [];
  const manifestSubjects: Record<string, { questions: number; topics: number; exams: number }> = {};
  let totalOptions = 0, totalCode = 0, totalNotes = 0, totalTopics = 0, totalExams = 0;

  for (const subj of SUBJECTS) {
    const dir = path.join(SRC, subj.dir);
    if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new Error(`Missing source folder ${subj.dir}`);

    // Read levels in a fixed order so topic order (first appearance) is deterministic.
    const rows: { q: RawQuestion; level: Level }[] = [];
    for (const level of LEVELS) {
      const list = JSON.parse(readFileSync(path.join(dir, `${level}.json`), "utf8")) as RawQuestion[];
      for (const q of list) rows.push({ q, level });
    }
    for (const { q } of rows) {
      if (q.subject !== subj.sourceName) throw new Error(`${q.id}: subject "${q.subject}" does not match "${subj.sourceName}"`);
    }

    const topicOrder: string[] = [];
    for (const { q } of rows) if (!topicOrder.includes(q.topic)) topicOrder.push(q.topic);
    const usedSlugs = new Set<string>();
    const topics = topicOrder.map((name, i) => {
      let slug = slugify(name), n = 2;
      while (usedSlugs.has(slug)) slug = `${slugify(name)}-${n++}`;
      usedSlugs.add(slug);
      return { name, slug, id: `t-${subj.slug}-${slug}`, order: i + 1 };
    });
    const topicByName = new Map(topics.map((t) => [t.name, t]));

    const examId = `exam-${subj.slug}-final`;
    const examRows = rows.filter((r) => r.level === "FINAL_EXAM");
    const topicFiles = new Map<string, { id: string; name: string; order: number; difficulties: Record<"easy" | "medium" | "hard", unknown[]> }>();
    for (const t of topics) topicFiles.set(t.name, { id: t.id, name: t.name, order: t.order, difficulties: { easy: [], medium: [], hard: [] } });

    for (const { q, level } of rows) {
      const options = LETTERS.map((L) => {
        const v = q.options[L];
        if (typeof v !== "string") throw new Error(`${q.id}: missing option ${L}`);
        return v;
      });
      const correct = LETTERS.indexOf(q.correct_answer as (typeof LETTERS)[number]);
      if (correct < 0) throw new Error(`${q.id}: invalid correct_answer ${q.correct_answer}`);
      const mapped = DB_DIFFICULTY[q.difficulty];
      if (!mapped) throw new Error(`${q.id}: unknown difficulty ${q.difficulty}`);
      const entry: Record<string, unknown> = {
        id: q.id,
        text: q.question,
        options,
        correct,
        explanation: q.explanation,
        code: q.code ?? null,
        sourceLevel: q.difficulty,
        sourceTopic: q.source.topic,
        sourceFile: q.source.file,
        verificationStatus: q.verification_status,
        supplementary: q.supplementary,
        language: q.language,
        examId: level === "FINAL_EXAM" ? examId : null,
      };
      if (q.discrepancy_note) entry.discrepancyNote = q.discrepancy_note;
      topicFiles.get(q.topic)!.difficulties[mapped].push(entry);
      allIds.push(q.id);
      totalOptions += options.length;
      if (q.code) totalCode++;
      if (q.discrepancy_note) totalNotes++;
    }

    const subjOut = path.join(OUT, subj.slug);
    mkdirSync(path.join(subjOut, "topics"), { recursive: true });
    writeFileSync(path.join(subjOut, "subject.json"), JSON.stringify({ id: subj.id, slug: subj.slug, name: subj.name, description: subj.description, icon: subj.icon, color: subj.color, order: subj.order }, null, 2) + "\n");
    const examTopicIds = [...new Set(examRows.map((r) => topicByName.get(r.q.topic)!.id))];
    const exams = examRows.length
      ? [{
          id: examId, title: "Yakuniy imtihon", description: `${subj.name} fani bo‘yicha yakuniy imtihon savollari`,
          durationMinutes: Math.max(EXAM_MIN_MINUTES, examRows.length * EXAM_MINUTES_PER_QUESTION), topicIds: examTopicIds,
        }]
      : [];
    writeFileSync(path.join(subjOut, "exams.json"), JSON.stringify(exams, null, 2) + "\n");
    for (const t of topics) writeFileSync(path.join(subjOut, "topics", `${t.slug}.json`), JSON.stringify(topicFiles.get(t.name), null, 2) + "\n");

    manifestSubjects[subj.slug] = { questions: rows.length, topics: topics.length, exams: exams.length };
    totalTopics += topics.length; totalExams += exams.length;
  }

  const manifest = {
    generatedFrom: "prisma/source-question-bank",
    totalSubjects: SUBJECTS.length, totalTopics, totalExams,
    totalQuestions: allIds.length, totalOptions, totalCodeSnippets: totalCode, totalDiscrepancyNotes: totalNotes,
    questionIdsSha256: createHash("sha256").update([...allIds].sort().join("\n")).digest("hex"),
    subjects: manifestSubjects,
  };
  writeFileSync(path.join(OUT, "_manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  console.log("Question bank converted:", JSON.stringify(manifest, null, 2));
  if (readdirSync(OUT).length === 0) throw new Error("No output written");
}

main();
