/**
 * Controlled cleanup of OLD SEED records (the removed seed system). DRY-RUN BY DEFAULT.
 *
 *   npm run legacy:cleanup                                              # report only: what exists, how it is classified
 *   npm run legacy:cleanup -- --execute --confirm-db=<database>         # delete the default scope (see below)
 *   npm run legacy:cleanup -- --execute --confirm-db=<db> --scope=demo,question-bank   # ALSO delete the quiz/exam question bank
 *
 * How records are recognised (prisma/legacy/legacy-seed-fingerprint.json):
 *   LEGACY_DEMO    Topic/Exam/Question of the old demo subjects (sub-math, sub-history, sub-programming, sub-english)  -> default scope
 *   QUESTION_BANK  records of the 2026-11-27 question-bank seed (exact ids in the fingerprint)                          -> only with --scope=...,question-bank
 *   UNKNOWN        anything else (other subjects, topics/questions not in the fingerprint)                              -> NEVER deleted unless --include-unknown, and
 *                  rows of subjects that are neither current nor legacy are never deleted at all (reported only).
 * The 4 current subjects (s-history, ...) are shared with Notes and are never deleted. Notes, NoteTopic, NoteSubtopic and NoteFlag are never touched
 * (personal notes that point at a deleted subject keep existing; their subject becomes empty).
 *
 * Safety: read-only inspection first; --execute needs --confirm-db=<name>; a REMOTE database additionally needs --i-have-a-backup;
 * everything runs in ONE transaction with guards (aborts if a record that is kept still references a record that would be deleted).
 * The password is never printed.
 */
import "dotenv/config";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { describeTarget, parseDatabaseUrl, pgConnectionString } from "../src/lib/db-url";

interface Fingerprint { currentSubjectIds: string[]; legacyDemoSubjectIds: string[]; topicIds: string[]; examIds: string[]; questionIds: string[]; counts: Record<string, number> }
type Klass = "LEGACY_DEMO" | "QUESTION_BANK" | "UNKNOWN";
const arg = (n: string) => { const h = process.argv.find((a) => a === `--${n}` || a.startsWith(`--${n}=`)); return h === undefined ? undefined : h.includes("=") ? h.slice(h.indexOf("=") + 1) : "true"; };
const fp: Fingerprint = JSON.parse(readFileSync(path.resolve(process.cwd(), "prisma/legacy/legacy-seed-fingerprint.json"), "utf8"));
const sets = { current: new Set(fp.currentSubjectIds), legacy: new Set(fp.legacyDemoSubjectIds), topic: new Set(fp.topicIds), exam: new Set(fp.examIds), question: new Set(fp.questionIds) };
const sample = (ids: string[], n = 6) => ids.slice(0, n).join(", ") + (ids.length > n ? `, … (+${ids.length - n})` : "");

function classify(kind: "topic" | "exam" | "question", id: string, subjectId: string): Klass | "KEEP_UNKNOWN_SUBJECT" {
  if (sets.legacy.has(subjectId)) return "LEGACY_DEMO";
  if (!sets.current.has(subjectId)) return "KEEP_UNKNOWN_SUBJECT";
  return sets[kind].has(id) ? "QUESTION_BANK" : "UNKNOWN";
}

async function main() {
  const url = process.env.DATABASE_URL; if (!url) throw new Error("DATABASE_URL is not set.");
  const target = parseDatabaseUrl(url);
  const execute = arg("execute") === "true";
  const scope = new Set((arg("scope") ?? "demo").split(",").map((s) => s.trim()).filter(Boolean));
  for (const s of scope) if (!["demo", "question-bank"].includes(s)) throw new Error(`Unknown --scope value "${s}" (use demo and/or question-bank)`);
  const includeUnknown = arg("include-unknown") === "true";
  console.log("Target (password hidden):\n" + describeTarget(target) + `\nMode:     ${execute ? "EXECUTE" : "DRY-RUN (nothing will be changed)"}\nScope:    ${[...scope].join(" + ")}${includeUnknown ? " + unknown rows under current subjects" : ""}\n`);
  if (execute) {
    if (arg("confirm-db") !== target.database) throw new Error(`Safety stop: add --confirm-db=${target.database} (after checking the target above and making a backup). Nothing was changed.`);
    if (!target.isLocal && arg("i-have-a-backup") !== "true") throw new Error("Safety stop: this is a REMOTE database. Make a backup (pg_dump) and add --i-have-a-backup. Nothing was changed.");
  }
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: pgConnectionString(url) }, { schema: target.schema }) });
  try {
    const [subjects, topics, exams, questions] = await Promise.all([
      prisma.subject.findMany({ select: { id: true, slug: true, name: true } }),
      prisma.topic.findMany({ select: { id: true, subjectId: true, name: true } }),
      prisma.exam.findMany({ select: { id: true, subjectId: true } }),
      prisma.question.findMany({ select: { id: true, subjectId: true, topicId: true, examId: true } }),
    ]);
    const subjectClass = (id: string) => (sets.current.has(id) ? "CURRENT (kept, shared with Notes)" : sets.legacy.has(id) ? "LEGACY_DEMO" : "UNKNOWN (kept, reported only)");
    console.log("Subjects in the database:");
    for (const s of subjects) console.log(`  ${s.id.padEnd(34)} slug=${s.slug.padEnd(28)} ${subjectClass(s.id)}   "${s.name}"`);

    const group = <T extends { id: string; subjectId: string }>(kind: "topic" | "exam" | "question", rows: T[]) => {
      const g: Record<string, T[]> = { LEGACY_DEMO: [], QUESTION_BANK: [], UNKNOWN: [], KEEP_UNKNOWN_SUBJECT: [] };
      for (const r of rows) g[classify(kind, r.id, r.subjectId)].push(r); return g;
    };
    const T = group("topic", topics), E = group("exam", exams), Q = group("question", questions);
    console.log("\nClassification of seed tables:");
    for (const [label, g] of [["Topic", T], ["Exam", E], ["Question", Q]] as const) console.log(`  ${label.padEnd(9)} LEGACY_DEMO ${String(g.LEGACY_DEMO.length).padStart(4)} · QUESTION_BANK ${String(g.QUESTION_BANK.length).padStart(4)} · UNKNOWN(under current subjects) ${String(g.UNKNOWN.length).padStart(3)} · under unknown subjects ${String(g.KEEP_UNKNOWN_SUBJECT.length).padStart(3)}`);
    const show = (l: string, ids: string[]) => { if (ids.length) console.log(`    ${l}: ${sample(ids)}`); };
    show("legacy topics", T.LEGACY_DEMO.map((x) => x.id)); show("legacy questions", Q.LEGACY_DEMO.map((x) => x.id));
    show("UNKNOWN topics (not in the fingerprint)", T.UNKNOWN.map((x) => `${x.id} "${(x as { name?: string }).name ?? ""}"`)); show("UNKNOWN questions", Q.UNKNOWN.map((x) => x.id));
    show("topics under unknown subjects (kept)", T.KEEP_UNKNOWN_SUBJECT.map((x) => x.id));

    // ---- what would be deleted ----
    const pick = <T extends { id: string }>(g: Record<string, T[]>): T[] => [...(scope.has("demo") ? g.LEGACY_DEMO : []), ...(scope.has("question-bank") ? g.QUESTION_BANK : []), ...(includeUnknown ? g.UNKNOWN : [])];
    const delQ = pick(Q), delE = pick(E), delT = pick(T);
    const delSubjects = scope.has("demo") ? subjects.filter((s) => sets.legacy.has(s.id)).map((s) => s.id) : [];
    const delQ_ids = new Set(delQ.map((q) => q.id)), delT_ids = new Set(delT.map((t) => t.id)), delE_ids = new Set(delE.map((e) => e.id)), delS_ids = new Set(delSubjects);
    const options = delQ.length ? await prisma.answerOption.count({ where: { questionId: { in: [...delQ_ids] } } }) : 0;
    const notesOnSubjects = delSubjects.length ? await prisma.note.count({ where: { subjectId: { in: delSubjects } } }) : 0;
    const noteTopicsOnSubjects = delSubjects.length ? await prisma.noteTopic.count({ where: { subjectId: { in: delSubjects } } }) : 0;

    // ---- guards: nothing that is kept may depend on something that is deleted ----
    const problems: string[] = [];
    for (const q of questions) {
      if (delQ_ids.has(q.id)) continue;
      if (delT_ids.has(q.topicId)) problems.push(`kept question ${q.id} belongs to topic ${q.topicId} which would be deleted`);
      if (q.examId && delE_ids.has(q.examId)) problems.push(`kept question ${q.id} belongs to exam ${q.examId} which would be deleted (it would silently become an ordinary quiz question)`);
      if (delS_ids.has(q.subjectId)) problems.push(`kept question ${q.id} belongs to subject ${q.subjectId} which would be deleted`);
    }
    for (const t of topics) if (!delT_ids.has(t.id) && delS_ids.has(t.subjectId)) problems.push(`kept topic ${t.id} belongs to subject ${t.subjectId} which would be deleted`);
    for (const e of exams) if (!delE_ids.has(e.id) && delS_ids.has(e.subjectId)) problems.push(`kept exam ${e.id} belongs to subject ${e.subjectId} which would be deleted`);
    if (noteTopicsOnSubjects) problems.push(`${noteTopicsOnSubjects} NoteTopic row(s) belong to a subject that would be deleted`);

    console.log(`\nWOULD DELETE: answer options ${options} · questions ${delQ.length} · exams ${delE.length} · topics ${delT.length} · subjects ${delSubjects.length} (${delSubjects.join(", ") || "-"})`);
    console.log(`KEPT:  current subjects ${[...sets.current].filter((id) => subjects.some((s) => s.id === id)).length} · questions ${questions.length - delQ.length} · topics ${topics.length - delT.length} · exams ${exams.length - delE.length}`);
    if (notesOnSubjects) console.log(`NOTE:  ${notesOnSubjects} personal note(s) reference a deleted subject; they are kept and only lose that subject link.`);
    if (!scope.has("question-bank") && (T.QUESTION_BANK.length || Q.QUESTION_BANK.length)) console.log("INFO:  the quiz/exam question bank is NOT in the default scope (Test ishlash / Imtihon rejimi use it). Add --scope=demo,question-bank to remove it too.");
    if ((T.UNKNOWN.length || Q.UNKNOWN.length || E.UNKNOWN.length) && !includeUnknown) console.log("INFO:  UNKNOWN rows under current subjects were not deleted. If you have verified that they are old chapters, add --include-unknown.");
    if (problems.length) { console.error("\n✖ Guard failed; nothing will be deleted:\n  - " + problems.slice(0, 20).join("\n  - ")); process.exitCode = 1; return; }

    const reportData = { at: new Date().toISOString(), database: target.database, mode: execute ? "execute" : "dry-run", scope: [...scope], includeUnknown, deleted: { answerOptions: options, questions: delQ.map((x) => x.id), exams: delE.map((x) => x.id), topics: delT.map((x) => x.id), subjects: delSubjects } };
    if (!execute) {
      console.log("\nDry-run finished. Nothing was changed. To apply: npm run legacy:cleanup -- --execute --confirm-db=" + target.database);
    } else {
      await prisma.$transaction(async (tx) => {
        const r = {
          questions: (await tx.question.deleteMany({ where: { id: { in: [...delQ_ids] } } })).count, // answer options are removed by ON DELETE CASCADE
          exams: (await tx.exam.deleteMany({ where: { id: { in: [...delE_ids] } } })).count,
          topics: (await tx.topic.deleteMany({ where: { id: { in: [...delT_ids] } } })).count,
          subjects: (await tx.subject.deleteMany({ where: { id: { in: delSubjects } } })).count,
        };
        if (r.questions !== delQ.length || r.exams !== delE.length || r.topics !== delT.length || r.subjects !== delSubjects.length) throw new Error(`Deleted counts differ from the plan (${JSON.stringify(r)}); transaction rolled back.`);
        console.log(`\n✔ Deleted: questions ${r.questions} (+ ${options} answer options by cascade) · exams ${r.exams} · topics ${r.topics} · subjects ${r.subjects}`);
      }, { timeout: 120_000 });
      const left = await prisma.answerOption.count({ where: { questionId: { in: [...delQ_ids] } } });
      if (left) throw new Error(`${left} answer options of deleted questions remain`);
      console.log("✔ Post-check passed: no leftovers of the deleted records.");
    }
    const out = arg("report"); if (out) { writeFileSync(out, JSON.stringify(reportData, null, 1) + "\n"); console.log(`Report written to ${out}`); }
  } finally { await prisma.$disconnect(); }
}
main().catch((e) => { console.error("\n✖ " + (e instanceof Error ? e.message : e)); process.exitCode = 1; });
