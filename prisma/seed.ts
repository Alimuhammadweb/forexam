/**
 * UniPrep question-bank seed.
 *
 *   npm run db:validate                              # validate + statistics, NO database access
 *   npm run db:seed -- --confirm-db=<database name>  # validate, preflight, then import
 *
 * Safety:
 *  - The whole data set is validated BEFORE any database connection is opened.
 *  - The import refuses to run unless --confirm-db=<name> matches the database in DATABASE_URL.
 *  - The import refuses to run when the database contains tables or migrations that do not belong
 *    to UniPrep (the symptom of a DATABASE_URL pointing at another project), unless
 *    --allow-foreign-tables is passed explicitly.
 *  - Subjects, topics, exams and questions are upserted by stable id and are never deleted.
 *    The only rows ever deleted are AnswerOption rows of a question being updated that are no
 *    longer part of that question (scoped by questionId).
 *  - Existing icon/colour/description of a subject and description/duration of an exam are NOT
 *    overwritten on update, because they may have been customised.
 *  - Each subject is imported in one transaction.
 */
import "dotenv/config";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../src/generated/prisma/client";
import { describeTarget, parseDatabaseUrl, pgConnectionString } from "../src/lib/db-url";

const DATA_DIR = path.resolve(process.cwd(), "prisma", "data");
const MIGRATIONS_DIR = path.resolve(process.cwd(), "prisma", "migrations");
const OPTION_COUNT = 4;
const DIFFICULTIES = ["easy", "medium", "hard"] as const;
type DifficultyKey = (typeof DIFFICULTIES)[number];
const DB_DIFFICULTY = { easy: "EASY", medium: "MEDIUM", hard: "HARD" } as const;
const UNIPREP_TABLES = new Set(["Subject", "Topic", "Exam", "Question", "AnswerOption", "_prisma_migrations"]);
const REQUIRED_QUESTION_COLUMNS = ["code", "sourceLevel", "sourceTopic", "sourceFile", "verificationStatus", "discrepancyNote", "supplementary", "language"];

// в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ data shapes в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ

interface RawQuestion {
  id: string; text: string; options: string[]; correct: number; explanation: string;
  code?: string | null; examId?: string | null; sourceLevel?: string; sourceTopic?: string; sourceFile?: string;
  verificationStatus?: string; supplementary?: boolean; language?: string; discrepancyNote?: string;
}
interface SubjectFile { id: string; slug: string; name: string; order?: number; description?: string; icon?: string; color?: string }
interface ExamFile { id: string; title: string; description?: string; durationMinutes?: number; topicIds: string[] }
interface TopicFile { id: string; name: string; order?: number; difficulties: Record<DifficultyKey, RawQuestion[]> }
interface Manifest {
  totalSubjects: number; totalTopics: number; totalExams: number; totalQuestions: number; totalOptions: number;
  totalCodeSnippets: number; totalDiscrepancyNotes: number; questionIdsSha256: string;
  subjects: Record<string, { questions: number; topics: number; exams: number }>;
}
interface LoadedTopic { file: string; slug: string; data: TopicFile }
interface LoadedSubject { dir: string; subject: SubjectFile; exams: ExamFile[]; topics: LoadedTopic[] }

class SeedError extends Error {}

// в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ loading в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ

const rel = (f: string) => path.relative(process.cwd(), f);

function readJson<T>(file: string, errors: string[]): T | undefined {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch (e) {
    errors.push(`${rel(file)}: cannot read/parse JSON (${(e as Error).message})`);
    return undefined;
  }
}

function load(errors: string[]): { subjects: LoadedSubject[]; manifest?: Manifest } {
  if (!existsSync(DATA_DIR)) { errors.push(`Data directory not found: ${rel(DATA_DIR)} (run: npm run bank:build)`); return { subjects: [] }; }
  const manifestFile = path.join(DATA_DIR, "_manifest.json");
  const manifest = existsSync(manifestFile) ? readJson<Manifest>(manifestFile, errors) : undefined;
  if (!manifest) errors.push(`${rel(manifestFile)}: manifest missing (needed to prove that no question is lost)`);

  const subjects: LoadedSubject[] = [];
  const dirs = readdirSync(DATA_DIR).filter((d) => statSync(path.join(DATA_DIR, d)).isDirectory()).sort();
  for (const d of dirs) {
    const dir = path.join(DATA_DIR, d);
    const subject = readJson<SubjectFile>(path.join(dir, "subject.json"), errors);
    const exams = readJson<ExamFile[]>(path.join(dir, "exams.json"), errors);
    const topicsDir = path.join(dir, "topics");
    const topics: LoadedTopic[] = [];
    if (!existsSync(topicsDir)) errors.push(`${rel(topicsDir)}: topics directory missing`);
    else {
      for (const f of readdirSync(topicsDir).filter((x) => x.endsWith(".json")).sort()) {
        const file = path.join(topicsDir, f);
        const data = readJson<TopicFile>(file, errors);
        if (data) topics.push({ file, slug: f.replace(/\.json$/, ""), data });
      }
    }
    if (subject && exams) subjects.push({ dir, subject, exams, topics });
  }
  return { subjects, manifest };
}

// в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ validation в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const nonEmpty = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const optionId = (questionId: string, index: number) => `o_${createHash("sha1").update(`${questionId}:${index}`).digest("hex").slice(0, 12)}`;
const allQuestions = (s: LoadedSubject) => s.topics.flatMap((t) => DIFFICULTIES.flatMap((d) => t.data.difficulties[d] ?? []));

function validate(subjects: LoadedSubject[], manifest: Manifest | undefined, errors: string[]): void {
  const subjectIds = new Set<string>(), subjectSlugs = new Set<string>();
  const topicIds = new Map<string, string>(), examIds = new Map<string, string>();
  const questionIds = new Map<string, string>(), optionIds = new Map<string, string>();
  const allIds: string[] = [];
  let codeCount = 0, noteCount = 0;

  if (subjects.length === 0) errors.push("No subjects found.");

  for (const s of subjects) {
    const sf = rel(path.join(s.dir, "subject.json"));
    const { subject } = s;
    if (!nonEmpty(subject.id)) errors.push(`${sf}: missing/empty subject id`);
    else if (subjectIds.has(subject.id)) errors.push(`${sf}: duplicate subject id "${subject.id}"`);
    else subjectIds.add(subject.id);
    if (!nonEmpty(subject.slug) || !SLUG_RE.test(subject.slug)) errors.push(`${sf}: invalid slug "${subject.slug}"`);
    else {
      if (subjectSlugs.has(subject.slug)) errors.push(`${sf}: duplicate subject slug "${subject.slug}"`);
      subjectSlugs.add(subject.slug);
      if (path.basename(s.dir) !== subject.slug) errors.push(`${sf}: slug "${subject.slug}" does not match directory "${path.basename(s.dir)}"`);
    }
    if (!nonEmpty(subject.name)) errors.push(`${sf}: empty subject name`);

    const subjectTopicIds = new Set<string>(), topicSlugs = new Set<string>();
    for (const t of s.topics) {
      const tf = rel(t.file), td = t.data;
      if (!nonEmpty(td.id)) errors.push(`${tf}: missing/empty topic id`);
      else {
        if (topicIds.has(td.id)) errors.push(`${tf}: duplicate topic id "${td.id}" (also in ${topicIds.get(td.id)})`);
        topicIds.set(td.id, tf); subjectTopicIds.add(td.id);
      }
      if (!SLUG_RE.test(t.slug)) errors.push(`${tf}: file name is not a valid slug`);
      if (topicSlugs.has(t.slug)) errors.push(`${tf}: duplicate topic slug "${t.slug}" in subject`);
      topicSlugs.add(t.slug);
      if (!nonEmpty(td.name)) errors.push(`${tf}: empty topic name`);
      if (!td.difficulties || typeof td.difficulties !== "object") { errors.push(`${tf}: missing "difficulties"`); continue; }
      for (const k of Object.keys(td.difficulties)) if (!(DIFFICULTIES as readonly string[]).includes(k)) errors.push(`${tf}: invalid difficulty key "${k}"`);
      for (const diff of DIFFICULTIES) {
        const list = td.difficulties[diff];
        if (!Array.isArray(list)) { errors.push(`${tf}: difficulties.${diff} must be an array`); continue; }
        for (const q of list) {
          validateQuestion(q, tf, questionIds, optionIds, allIds, errors);
          if (q?.code) codeCount++;
          if (q?.discrepancyNote) noteCount++;
        }
      }
    }

    const examIdsInSubject = new Set<string>();
    const ef = rel(path.join(s.dir, "exams.json"));
    for (const e of s.exams) {
      if (!nonEmpty(e.id)) { errors.push(`${ef}: exam with empty id`); continue; }
      if (examIds.has(e.id)) errors.push(`${ef}: duplicate exam id "${e.id}"`);
      examIds.set(e.id, ef); examIdsInSubject.add(e.id);
      if (!nonEmpty(e.title)) errors.push(`${ef}: exam "${e.id}" has empty title`);
      if (e.durationMinutes != null && (!Number.isInteger(e.durationMinutes) || e.durationMinutes < 1)) errors.push(`${ef}: exam "${e.id}" has invalid durationMinutes`);
      if (!Array.isArray(e.topicIds) || e.topicIds.length === 0) errors.push(`${ef}: exam "${e.id}" references no topics`);
      for (const tid of e.topicIds ?? []) if (!subjectTopicIds.has(tid)) errors.push(`${ef}: exam "${e.id}" references unknown topic "${tid}"`);
    }
    for (const t of s.topics) for (const q of DIFFICULTIES.flatMap((d) => t.data.difficulties?.[d] ?? [])) {
      if (q.examId && !examIdsInSubject.has(q.examId)) errors.push(`${rel(t.file)} question ${q.id}: examId "${q.examId}" is not an exam of subject "${subject.id}"`);
    }
  }

  if (manifest) {
    const eq = (label: string, expected: number, got: number) => { if (expected !== got) errors.push(`Manifest expects ${expected} ${label} but ${got} were found`); };
    eq("subjects", manifest.totalSubjects, subjects.length);
    eq("topics", manifest.totalTopics, subjects.reduce((n, s) => n + s.topics.length, 0));
    eq("exams", manifest.totalExams, subjects.reduce((n, s) => n + s.exams.length, 0));
    eq("questions", manifest.totalQuestions, allIds.length);
    eq("answer options", manifest.totalOptions, allIds.length * OPTION_COUNT);
    eq("code snippets", manifest.totalCodeSnippets, codeCount);
    eq("discrepancy notes", manifest.totalDiscrepancyNotes, noteCount);
    const sha = createHash("sha256").update([...allIds].sort().join("\n")).digest("hex");
    if (sha !== manifest.questionIdsSha256) errors.push("Question ID set does not match the manifest checksum (a question was added, removed or renamed)");
    for (const s of subjects) {
      const exp = manifest.subjects[s.subject.slug];
      if (!exp) { errors.push(`Manifest has no entry for subject "${s.subject.slug}"`); continue; }
      if (allQuestions(s).length !== exp.questions) errors.push(`Subject "${s.subject.slug}": manifest expects ${exp.questions} questions, found ${allQuestions(s).length}`);
      if (s.topics.length !== exp.topics) errors.push(`Subject "${s.subject.slug}": manifest expects ${exp.topics} topics, found ${s.topics.length}`);
    }
  }
}

function validateQuestion(q: RawQuestion, file: string, questionIds: Map<string, string>, optionIds: Map<string, string>, all: string[], errors: string[]): void {
  const tag = `${file} question ${nonEmpty(q?.id) ? q.id : "<missing id>"}`;
  if (!nonEmpty(q?.id)) { errors.push(`${tag}: missing/empty id`); return; }
  if (questionIds.has(q.id)) errors.push(`${tag}: duplicate question id (also in ${questionIds.get(q.id)})`);
  questionIds.set(q.id, file);
  all.push(q.id);
  if (!nonEmpty(q.text)) errors.push(`${tag}: empty text`);
  if (typeof q.explanation !== "string") errors.push(`${tag}: explanation must be a string`);
  if (q.code != null && typeof q.code !== "string") errors.push(`${tag}: code must be a string or null`);
  if (q.discrepancyNote != null && typeof q.discrepancyNote !== "string") errors.push(`${tag}: discrepancyNote must be a string`);
  if (!Array.isArray(q.options) || q.options.length !== OPTION_COUNT) {
    errors.push(`${tag}: must have exactly ${OPTION_COUNT} options (found ${Array.isArray(q.options) ? q.options.length : "none"})`);
    return;
  }
  q.options.forEach((o, i) => {
    if (!nonEmpty(o)) errors.push(`${tag}: option ${i} is empty`);
    const oid = optionId(q.id, i);
    if (optionIds.has(oid)) errors.push(`${tag}: duplicate option id "${oid}"`);
    optionIds.set(oid, file);
  });
  if (new Set(q.options.map((o) => (o ?? "").trim())).size !== q.options.length) errors.push(`${tag}: options are not all distinct`);
  if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct >= OPTION_COUNT) errors.push(`${tag}: "correct" must be an integer 0..${OPTION_COUNT - 1} (got ${JSON.stringify(q.correct)})`);
}

// в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ reporting в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ

interface Stats { subjects: number; topics: number; exams: number; questions: number; easy: number; medium: number; hard: number; options: number; code: number; notes: number; examQuestions: number }
const emptyStats = (): Stats => ({ subjects: 0, topics: 0, exams: 0, questions: 0, easy: 0, medium: 0, hard: 0, options: 0, code: 0, notes: 0, examQuestions: 0 });

function subjectStats(s: LoadedSubject): Stats {
  const st = emptyStats();
  st.subjects = 1; st.topics = s.topics.length; st.exams = s.exams.length;
  for (const t of s.topics) for (const d of DIFFICULTIES) for (const q of t.data.difficulties[d]) {
    st[d]++; st.questions++; st.options += OPTION_COUNT;
    if (q.code) st.code++; if (q.discrepancyNote) st.notes++; if (q.examId) st.examQuestions++;
  }
  return st;
}

function printReport(subjects: LoadedSubject[], title: string): void {
  const total = emptyStats();
  console.log(`\nв•ђв•ђв•ђ ${title} в•ђв•ђв•ђ`);
  for (const s of subjects) {
    const st = subjectStats(s);
    for (const k of Object.keys(total) as (keyof Stats)[]) total[k] += st[k];
    console.log(`  ${s.subject.name.padEnd(40)} topics=${String(st.topics).padStart(3)}  questions=${String(st.questions).padStart(3)}  (easy ${st.easy} / medium ${st.medium} / hard ${st.hard})  options=${st.options}  code=${st.code}  exam=${st.examQuestions}`);
  }
  console.log("  " + "в”Ђ".repeat(110));
  console.log(`  Subjects ${total.subjects} В· Topics ${total.topics} В· Exams ${total.exams} В· Questions ${total.questions} В· Options ${total.options}`);
  console.log(`  EASY ${total.easy} В· MEDIUM ${total.medium} В· HARD ${total.hard}   Python code snippets ${total.code} В· Discrepancy notes ${total.notes} В· Exam questions ${total.examQuestions}\n`);
}

// в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ import в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ

function arg(name: string): string | undefined {
  const hit = process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  return hit === undefined ? undefined : hit.includes("=") ? hit.slice(hit.indexOf("=") + 1) : "true";
}

async function preflight(prisma: PrismaClient, subjects: LoadedSubject[], schema: string, allowForeign: boolean) {
  if (!/^[A-Za-z0-9_]+$/.test(schema)) throw new SeedError(`Unsupported schema name "${schema}".`);
  const problems: string[] = [];

  const tables = await prisma.$queryRaw<{ table_name: string }[]>`SELECT table_name FROM information_schema.tables WHERE table_schema = ${schema} AND table_type = 'BASE TABLE'`;
  const names = tables.map((t) => t.table_name);
  const missing = ["Subject", "Topic", "Exam", "Question", "AnswerOption"].filter((n) => !names.includes(n));
  if (missing.length) throw new SeedError(`Tables missing in schema "${schema}": ${missing.join(", ")}.\nApply the migrations first (npm run db:deploy). Nothing was written.`);

  const columns = await prisma.$queryRaw<{ column_name: string }[]>`SELECT column_name FROM information_schema.columns WHERE table_schema = ${schema} AND table_name = 'Question'`;
  const lacking = REQUIRED_QUESTION_COLUMNS.filter((c) => !columns.some((x) => x.column_name === c));
  if (lacking.length) throw new SeedError(`"Question" has no column(s): ${lacking.join(", ")}.\nMigration 20261127000000_add_question_source_metadata has not been applied (npm run db:deploy). Nothing was written.`);

  const foreign = names.filter((n) => !UNIPREP_TABLES.has(n));
  const ours = existsSync(MIGRATIONS_DIR) ? new Set(readdirSync(MIGRATIONS_DIR).filter((d) => statSync(path.join(MIGRATIONS_DIR, d)).isDirectory())) : new Set<string>();
  let foreignMigrations: string[] = [];
  if (names.includes("_prisma_migrations")) {
    const rows = await prisma.$queryRaw<{ migration_name: string }[]>(Prisma.sql`SELECT migration_name FROM ${Prisma.raw(`"${schema}"."_prisma_migrations"`)}`);
    foreignMigrations = rows.map((r) => r.migration_name).filter((m) => !ours.has(m));
  }
  if ((foreign.length || foreignMigrations.length) && !allowForeign) {
    throw new SeedError([
      "This database contains objects that do not belong to UniPrep - it may be another project's database:",
      foreign.length ? `  - other tables: ${foreign.slice(0, 15).join(", ")}${foreign.length > 15 ? ", ..." : ""}` : "",
      foreignMigrations.length ? `  - other migrations: ${foreignMigrations.slice(0, 10).join(", ")}${foreignMigrations.length > 10 ? ", ..." : ""}` : "",
      "Nothing was written. Create a separate PostgreSQL database for UniPrep (see README_IMPORT.md),",
      "or re-run with --allow-foreign-tables if you have verified that this is intentional.",
    ].filter(Boolean).join("\n"));
  }

  const subjectIds = subjects.map((s) => s.subject.id);
  const existingSubjects = await prisma.subject.findMany({ where: { OR: [{ id: { in: subjectIds } }, { slug: { in: subjects.map((s) => s.subject.slug) } }] }, select: { id: true, slug: true } });
  for (const e of existingSubjects) {
    const match = subjects.find((s) => s.subject.id === e.id || s.subject.slug === e.slug);
    if (match && (match.subject.id !== e.id || match.subject.slug !== e.slug)) problems.push(`Subject conflict: DB has id="${e.id}" slug="${e.slug}", data has id="${match.subject.id}" slug="${match.subject.slug}"`);
  }
  for (const s of subjects) {
    const dbTopics = await prisma.topic.findMany({ where: { subjectId: s.subject.id }, select: { id: true, slug: true } });
    for (const t of s.topics) {
      const clash = dbTopics.find((d) => d.slug === t.slug && d.id !== t.data.id);
      if (clash) problems.push(`Topic conflict in "${s.subject.slug}": slug "${t.slug}" exists with id "${clash.id}", data uses id "${t.data.id}"`);
    }
    const existingQ = await prisma.question.findMany({ where: { id: { in: allQuestions(s).map((q) => q.id) } }, select: { id: true, subjectId: true } });
    for (const q of existingQ) if (q.subjectId !== s.subject.id) problems.push(`Question "${q.id}" already exists under subject "${q.subjectId}", data places it in "${s.subject.id}"`);
  }
  if (problems.length) throw new SeedError("Database preflight failed; nothing was written:\n  - " + problems.join("\n  - "));
  return { foreignTables: foreign, unrelatedMigrations: foreignMigrations };
}

interface Tally { subjects: [number, number]; topics: [number, number]; exams: [number, number]; questions: [number, number]; options: number; removedOptions: number }

async function importSubject(tx: Prisma.TransactionClient, s: LoadedSubject, tally: Tally): Promise<void> {
  const sub = s.subject;
  const hadSubject = (await tx.subject.count({ where: { id: sub.id } })) > 0;
  await tx.subject.upsert({
    where: { id: sub.id },
    create: { id: sub.id, slug: sub.slug, name: sub.name, order: sub.order ?? 0, description: sub.description ?? "", icon: sub.icon ?? "book-open", color: sub.color ?? "blue" },
    update: { slug: sub.slug, name: sub.name, order: sub.order ?? 0 },
  });
  tally.subjects[hadSubject ? 1 : 0]++;

  for (const e of s.exams) {
    const had = (await tx.exam.count({ where: { id: e.id } })) > 0;
    await tx.exam.upsert({
      where: { id: e.id },
      create: { id: e.id, title: e.title, subjectId: sub.id, description: e.description ?? "", durationMinutes: e.durationMinutes ?? 60 },
      update: { title: e.title, subjectId: sub.id },
    });
    tally.exams[had ? 1 : 0]++;
  }

  for (const t of s.topics) {
    const hadTopic = (await tx.topic.count({ where: { id: t.data.id } })) > 0;
    await tx.topic.upsert({
      where: { id: t.data.id },
      create: { id: t.data.id, slug: t.slug, name: t.data.name, order: t.data.order ?? 0, subjectId: sub.id },
      update: { slug: t.slug, name: t.data.name, order: t.data.order ?? 0, subjectId: sub.id },
    });
    tally.topics[hadTopic ? 1 : 0]++;

    let order = 0;
    for (const diff of DIFFICULTIES) for (const q of t.data.difficulties[diff]) {
      order += 1;
      const fields = {
        text: q.text, explanation: q.explanation, difficulty: DB_DIFFICULTY[diff], order,
        subjectId: sub.id, topicId: t.data.id, examId: q.examId ?? null,
        code: q.code ?? null, sourceLevel: q.sourceLevel ?? null, sourceTopic: q.sourceTopic ?? null, sourceFile: q.sourceFile ?? null,
        verificationStatus: q.verificationStatus ?? null, discrepancyNote: q.discrepancyNote ?? null,
        supplementary: q.supplementary ?? false, language: q.language ?? "uz",
      };
      const hadQ = (await tx.question.count({ where: { id: q.id } })) > 0;
      await tx.question.upsert({ where: { id: q.id }, create: { id: q.id, ...fields }, update: fields });
      tally.questions[hadQ ? 1 : 0]++;

      const keep: string[] = [];
      for (let i = 0; i < q.options.length; i++) {
        // Opaque but stable id: must not reveal the option's position or correctness.
        const id = optionId(q.id, i);
        keep.push(id);
        const od = { text: q.options[i], isCorrect: i === q.correct, order: i, questionId: q.id };
        await tx.answerOption.upsert({ where: { id }, create: { id, ...od }, update: od });
        tally.options++;
      }
      const removed = await tx.answerOption.deleteMany({ where: { questionId: q.id, id: { notIn: keep } } });
      tally.removedOptions += removed.count;
    }
  }
}

async function verifyImport(prisma: PrismaClient, subjects: LoadedSubject[]): Promise<string[]> {
  const problems: string[] = [];
  for (const s of subjects) {
    const expected = allQuestions(s);
    const rows = await prisma.question.findMany({
      where: { id: { in: expected.map((q) => q.id) } },
      select: { id: true, subjectId: true, text: true, code: true, examId: true, options: { select: { isCorrect: true } } },
    });
    if (rows.length !== expected.length) problems.push(`${s.subject.slug}: expected ${expected.length} questions in DB, found ${rows.length}`);
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const q of expected) {
      const r = byId.get(q.id);
      if (!r) continue;
      if (r.options.length !== OPTION_COUNT) problems.push(`Question ${q.id}: DB has ${r.options.length} options (expected ${OPTION_COUNT})`);
      if (r.options.filter((o) => o.isCorrect).length !== 1) problems.push(`Question ${q.id}: DB has ${r.options.filter((o) => o.isCorrect).length} correct options (expected 1)`);
      if (r.text !== q.text) problems.push(`Question ${q.id}: stored text differs from the data file`);
      if ((r.code ?? null) !== (q.code ?? null)) problems.push(`Question ${q.id}: stored code differs from the data file`);
      if ((r.examId ?? null) !== (q.examId ?? null)) problems.push(`Question ${q.id}: stored examId differs from the data file`);
    }
  }
  return problems;
}

// в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ main в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ

async function main(): Promise<void> {
  const validateOnly = process.argv.includes("--validate-only");
  const errors: string[] = [];
  const { subjects, manifest } = load(errors);
  if (errors.length === 0) validate(subjects, manifest, errors);
  if (errors.length > 0) {
    console.error(`\nвњ– Validation failed with ${errors.length} error(s). The database was NOT touched.\n`);
    errors.forEach((e) => console.error("  - " + e));
    process.exitCode = 1;
    return;
  }
  console.log("вњ” Validation passed (no database connection was opened).");
  if (validateOnly) { printReport(subjects, "Validation statistics"); return; }

  const url = process.env.DATABASE_URL;
  if (!url) throw new SeedError("DATABASE_URL is not set.");
  const target = parseDatabaseUrl(url);
  console.log("\nImport target (password hidden):\n" + describeTarget(target));
  const confirm = arg("confirm-db");
  if (confirm !== target.database) {
    throw new SeedError(
      `\nSafety stop: the import needs an explicit confirmation of the target database.\n` +
      `Verify the target above, make a backup, then run:\n  npm run db:seed -- --confirm-db=${target.database}\n` +
      `Nothing was written.`,
    );
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: pgConnectionString(url) }, { schema: target.schema }) });
  try {
    await prisma.$connect();
    const pre = await preflight(prisma, subjects, target.schema, arg("allow-foreign-tables") === "true");
    if (pre.foreignTables.length || pre.unrelatedMigrations.length) console.warn("вљ  Continuing because --allow-foreign-tables was given.");
    const tally: Tally = { subjects: [0, 0], topics: [0, 0], exams: [0, 0], questions: [0, 0], options: 0, removedOptions: 0 };
    for (const s of subjects) {
      await prisma.$transaction((tx) => importSubject(tx, s, tally), { timeout: 600_000, maxWait: 20_000 });
      console.log(`  вњ“ ${s.subject.name}`);
    }
    const problems = await verifyImport(prisma, subjects);
    if (problems.length) throw new Error("Post-import verification failed:\n  - " + problems.slice(0, 30).join("\n  - "));
    printReport(subjects, "Import complete");
    const line = (label: string, [created, updated]: [number, number]) => console.log(`  ${label.padEnd(10)} created ${String(created).padStart(3)} В· updated ${String(updated).padStart(3)}`);
    line("Subjects", tally.subjects); line("Topics", tally.topics); line("Exams", tally.exams); line("Questions", tally.questions);
    console.log(`  Options    upserted ${tally.options} В· obsolete options removed ${tally.removedOptions}`);
    console.log("  Post-import verification passed (counts, correct-answer uniqueness, text, code, exam links).");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof SeedError ? `\nвњ– ${e.message}` : e);
  process.exitCode = 1;
});

