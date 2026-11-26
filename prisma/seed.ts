import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, Difficulty } from "../src/generated/prisma/client";

/**
 * Idempotent seed. Source layout: prisma/data/<subject>/{subject.json, exams.json, topics/<topic>.json}
 * Hierarchy inside a topic file: difficulties -> easy|medium|hard -> questions.
 * Uses upsert with stable ids; never deletes existing rows.
 */

interface SubjectFile { id: string; slug: string; name: string; description?: string; icon?: string; color?: string; order?: number }
interface ExamFile { id: string; title: string; description?: string; durationMinutes: number; topics: string[] }
interface QuestionFile { id: string; text: string; options: string[]; correct: number; explanation?: string }
interface TopicFile {
  id: string; name: string; order?: number;
  difficulties: Partial<Record<"easy" | "medium" | "hard", QuestionFile[]>>;
}

const DIFFICULTIES: Array<["easy" | "medium" | "hard", Difficulty]> = [
  ["easy", Difficulty.EASY], ["medium", Difficulty.MEDIUM], ["hard", Difficulty.HARD],
];

const readJson = <T,>(file: string): T => JSON.parse(fs.readFileSync(file, "utf8")) as T;

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  const root = path.join(__dirname, "data");
  let questionCount = 0;

  for (const dir of fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    const base = path.join(root, dir.name);
    const s = readJson<SubjectFile>(path.join(base, "subject.json"));
    const subjectData = { slug: s.slug, name: s.name, description: s.description ?? "", icon: s.icon ?? "book-open", color: s.color ?? "blue", order: s.order ?? 0 };
    await prisma.subject.upsert({ where: { id: s.id }, update: subjectData, create: { id: s.id, ...subjectData } });

    const topicDir = path.join(base, "topics");
    const topicFiles = fs.existsSync(topicDir) ? fs.readdirSync(topicDir).filter((f) => f.endsWith(".json")) : [];
    const topicIdBySlug = new Map<string, string>();

    for (const file of topicFiles) {
      const slug = file.replace(/\.json$/, "");
      const t = readJson<TopicFile>(path.join(topicDir, file));
      topicIdBySlug.set(slug, t.id);
      const topicData = { slug, name: t.name, order: t.order ?? 0, subjectId: s.id };
      await prisma.topic.upsert({ where: { id: t.id }, update: topicData, create: { id: t.id, ...topicData } });
    }

    const examFile = path.join(base, "exams.json");
    const exams = fs.existsSync(examFile) ? readJson<ExamFile[]>(examFile) : [];
    const examIdByTopic = new Map<string, string>();
    for (const e of exams) {
      const examData = { title: e.title, description: e.description ?? "", durationMinutes: e.durationMinutes, subjectId: s.id };
      await prisma.exam.upsert({ where: { id: e.id }, update: examData, create: { id: e.id, ...examData } });
      for (const slug of e.topics) {
        const tid = topicIdBySlug.get(slug);
        if (tid) examIdByTopic.set(tid, e.id);
      }
    }

    for (const file of topicFiles) {
      const t = readJson<TopicFile>(path.join(topicDir, file));
      const examId = examIdByTopic.get(t.id) ?? null;
      let order = 0;
      for (const [key, difficulty] of DIFFICULTIES) {
        for (const q of t.difficulties[key] ?? []) {
          if (q.correct < 0 || q.correct >= q.options.length) throw new Error(`Invalid correct index in ${q.id}`);
          const data = { text: q.text, explanation: q.explanation ?? "", difficulty, order: order++, subjectId: s.id, topicId: t.id, examId };
          await prisma.question.upsert({ where: { id: q.id }, update: data, create: { id: q.id, ...data } });
          for (let i = 0; i < q.options.length; i++) {
            const od = { text: q.options[i], isCorrect: i === q.correct, order: i, questionId: q.id };
            // Opaque but stable id: must not reveal the option's position or correctness.
            const oid = `o_${createHash("sha1").update(`${q.id}:${i}`).digest("hex").slice(0, 12)}`;
            await prisma.answerOption.upsert({ where: { id: oid }, update: od, create: { id: oid, ...od } });
          }
          questionCount++;
        }
      }
    }
    console.log(`✓ ${s.name}`);
  }
  console.log(`Seed complete: ${questionCount} questions processed (upserted).`);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
