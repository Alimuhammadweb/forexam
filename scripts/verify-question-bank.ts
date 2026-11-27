/**
 * Independent check: compares prisma/data (what the seed imports) against the ORIGINAL files in
 * prisma/source-question-bank, field by field. Offline - never touches a database.
 *
 *   npm run bank:verify
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SRC = path.join(ROOT, "prisma", "source-question-bank");
const DATA = path.join(ROOT, "prisma", "data");
const LEVELS = ["EASY", "MEDIUM", "HARD", "EXPERT", "FINAL_EXAM"];
const LETTERS = ["A", "B", "C", "D"];
const MAP: Record<string, string> = { easy: "easy", medium: "medium", hard: "hard", expert: "hard", final_exam: "hard" };

interface Raw { id: string; subject: string; topic: string; difficulty: string; language: string; question: string; code: string | null; options: Record<string, string>; correct_answer: string; explanation: string; source: { file: string; topic: string }; verification_status: string; supplementary: boolean; discrepancy_note?: string }
interface Seed { id: string; text: string; options: string[]; correct: number; explanation: string; code: string | null; sourceLevel: string; sourceTopic: string; sourceFile: string; verificationStatus: string; supplementary: boolean; language: string; examId: string | null; discrepancyNote?: string }
interface TopicFile { id: string; name: string; difficulties: Record<string, Seed[]> }

const errors: string[] = [];
const err = (m: string) => errors.push(m);
const readJson = <T,>(f: string) => JSON.parse(readFileSync(f, "utf8")) as T;

const raw = new Map<string, { q: Raw; level: string }>();
for (const d of readdirSync(SRC, { withFileTypes: true }).filter((x) => x.isDirectory())) {
  if (!existsSync(path.join(SRC, d.name, "EASY.json"))) continue;
  for (const level of LEVELS) for (const q of readJson<Raw[]>(path.join(SRC, d.name, `${level}.json`))) {
    if (raw.has(q.id)) err(`source has duplicate id ${q.id}`);
    raw.set(q.id, { q, level });
  }
}

const seen = new Set<string>();
let options = 0, code = 0, notes = 0, topics = 0, exams = 0, examQuestions = 0;
const mapped = { easy: 0, medium: 0, hard: 0 };
const bySourceLevel: Record<string, number> = {};

for (const sd of readdirSync(DATA, { withFileTypes: true }).filter((x) => x.isDirectory())) {
  const base = path.join(DATA, sd.name);
  const subject = readJson<{ id: string; name: string }>(path.join(base, "subject.json"));
  const examList = readJson<{ id: string; topicIds: string[] }[]>(path.join(base, "exams.json"));
  exams += examList.length;
  const examIds = new Set(examList.map((e) => e.id));
  for (const f of readdirSync(path.join(base, "topics")).filter((x) => x.endsWith(".json"))) {
    const t = readJson<TopicFile>(path.join(base, "topics", f));
    topics++;
    for (const [key, list] of Object.entries(t.difficulties)) for (const s of list) {
      const hit = raw.get(s.id);
      const tag = `${s.id}`;
      if (!hit) { err(`${tag}: not present in the source bank`); continue; }
      if (seen.has(s.id)) err(`${tag}: imported twice`);
      seen.add(s.id);
      const { q, level } = hit;
      if (s.text !== q.question) err(`${tag}: question text differs`);
      LETTERS.forEach((L, i) => { if (s.options[i] !== q.options[L]) err(`${tag}: option ${L} differs`); });
      if (LETTERS[s.correct] !== q.correct_answer) err(`${tag}: correct answer differs (${LETTERS[s.correct]} vs ${q.correct_answer})`);
      if (s.explanation !== q.explanation) err(`${tag}: explanation differs`);
      if ((s.code ?? null) !== (q.code ?? null)) err(`${tag}: code differs`);
      if ((s.discrepancyNote ?? null) !== (q.discrepancy_note ?? null)) err(`${tag}: discrepancy note differs`);
      if (s.sourceLevel !== q.difficulty) err(`${tag}: sourceLevel ${s.sourceLevel} != ${q.difficulty}`);
      if (MAP[q.difficulty] !== key) err(`${tag}: stored under "${key}" but ${q.difficulty} maps to ${MAP[q.difficulty]}`);
      if (t.name !== q.topic) err(`${tag}: topic "${t.name}" != source topic "${q.topic}"`);
      if (subject.name === "" || s.sourceTopic !== q.source.topic || s.sourceFile !== q.source.file) err(`${tag}: source reference differs`);
      if (s.verificationStatus !== q.verification_status || s.supplementary !== q.supplementary || s.language !== q.language) err(`${tag}: verification metadata differs`);
      const expectExam = level === "FINAL_EXAM";
      if (expectExam !== (s.examId !== null)) err(`${tag}: examId ${s.examId} inconsistent with level ${level}`);
      if (s.examId && !examIds.has(s.examId)) err(`${tag}: examId ${s.examId} is not an exam of this subject`);
      if (s.examId) examQuestions++;
      options += s.options.length; if (s.code) code++; if (s.discrepancyNote) notes++;
      mapped[key as keyof typeof mapped]++;
      bySourceLevel[q.difficulty] = (bySourceLevel[q.difficulty] ?? 0) + 1;
    }
  }
}
for (const id of raw.keys()) if (!seen.has(id)) err(`${id}: source question missing from prisma/data`);

const expect = { questions: 192, options: 768, code: 66, notes: 3, topics: 122, exams: 4 };
const got = { questions: seen.size, options, code, notes, topics, exams };
for (const k of Object.keys(expect) as (keyof typeof expect)[]) if (got[k] !== expect[k]) err(`expected ${expect[k]} ${k}, found ${got[k]}`);

console.log(`Source questions: ${raw.size}   Imported-data questions: ${seen.size}`);
console.log(`Topics: ${topics}   Exams: ${exams}   Options: ${options}   Code snippets: ${code}   Discrepancy notes: ${notes}`);
console.log(`Difficulty (DB enum): EASY ${mapped.easy}, MEDIUM ${mapped.medium}, HARD ${mapped.hard}`);
console.log(`sourceLevel: ${Object.entries(bySourceLevel).map(([k, v]) => `${k}=${v}`).join(", ")}`);
console.log(`Questions assigned to an exam (no duplicates): ${examQuestions}`);
if (errors.length) { console.error(`\nFAILED: ${errors.length} problem(s)`); errors.slice(0, 40).forEach((e) => console.error(" - " + e)); process.exit(1); }
console.log("\nOK: every field of all 192 questions matches the original files.");
