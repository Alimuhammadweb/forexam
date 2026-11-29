/**
 * UniPrep study-notes import (the ONLY import command of the project).
 *
 *   npm run notes:validate                               # validate + statistics, NO database access
 *   npm run notes:import -- --confirm-db=<database>      # validate, preflight, import, verify
 *
 * Options:  --no-prune            keep imported notes that are no longer in the archive
 *           --report=<file.md>    also write the import report to a file
 *           --allow-foreign-tables  skip the "this looks like another project's database" protection
 *
 * Safety:
 *  - The archive is validated BEFORE any database connection is opened.
 *  - Refuses to run without --confirm-db=<name matching DATABASE_URL> and on databases with foreign tables/migrations.
 *  - Only touches Subject (name of the 4 course subjects), NoteTopic, NoteSubtopic, Note (origin = IMPORTED) and NoteFlag.
 *    It never reads or writes Question / AnswerOption / Exam / Topic, and never touches personal notes (origin = USER).
 *  - Idempotent: stable ids; unchanged rows are not written (updatedAt stays), changed rows are updated.
 *  - Pruning (default) removes only IMPORTED notes / subtopics / topics / flags that vanished from the archive.
 */
import "dotenv/config";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../src/generated/prisma/client";
import { describeTarget, parseDatabaseUrl, pgConnectionString } from "../src/lib/db-url";
import { buildPlan, validatePlan, type Archive, type FlagReview, type Plan } from "./notes-import/build";

const DATA = path.resolve(process.cwd(), "prisma", "notes-data");
const MIGRATIONS_DIR = path.resolve(process.cwd(), "prisma", "migrations");
const OWN_TABLES = new Set(["Subject", "Topic", "Exam", "Question", "AnswerOption", "NoteTopic", "NoteSubtopic", "Note", "NoteFlag", "_prisma_migrations"]);
const NOTE_TABLES = ["NoteTopic", "NoteSubtopic", "Note", "NoteFlag"];

class ImportError extends Error {}
const arg = (n: string) => { const h = process.argv.find((a) => a === `--${n}` || a.startsWith(`--${n}=`)); return h === undefined ? undefined : h.includes("=") ? h.slice(h.indexOf("=") + 1) : "true"; };

function loadPlan(): { plan: Plan; errors: string[]; archive: Archive; examples: { total: number; matching: number } } {
  const errors: string[] = [];
  const read = <T>(f: string): T | undefined => { try { return JSON.parse(readFileSync(path.join(DATA, f), "utf8")) as T; } catch (e) { errors.push(`${f}: cannot read/parse (${(e as Error).message})`); } };
  const archive = read<Archive>("UniPrep_Study_Notes.json");
  const review = read<{ flags: Record<string, FlagReview>; examples: { total: number; matching: number } }>("flag-review.json");
  if (!archive || !review) throw new ImportError(errors.join("\n"));
  const plan = buildPlan(archive, review.flags, errors);
  errors.push(...validatePlan(plan));
  const nFlags = plan.flags.length, nList = archive.verification_list.length;
  if (nFlags !== nList) errors.push(`archive has ${nList} verification items but ${nFlags} flags were planned`);
  if (Object.keys(review.flags).length !== nList) errors.push(`flag-review.json has ${Object.keys(review.flags).length} entries, expected ${nList}`);
  return { plan, errors, archive, examples: review.examples };
}

/* ───────── statistics / report ───────── */
function stats(plan: Plan) {
  const rows = plan.subjects.map((s) => {
    const topics = plan.topics.filter((t) => t.subjectId === s.id);
    const notes = plan.notes.filter((n) => n.subjectId === s.id);
    return {
      subject: s, topics: topics.map((t) => ({ t, subtopics: plan.subtopics.filter((x) => x.topicId === t.id).length, notes: notes.filter((n) => n.topicId === t.id).length, flags: plan.flags.filter((f) => plan.subtopics.find((x) => x.id === f.subtopicId)?.topicId === t.id).length })),
      notes: notes.length, subtopics: plan.subtopics.filter((x) => topics.some((t) => t.id === x.topicId)).length,
      imp: { MUST_MEMORIZE: notes.filter((n) => n.importance === "MUST_MEMORIZE").length, IMPORTANT: notes.filter((n) => n.importance === "IMPORTANT").length, UNDERSTAND: notes.filter((n) => n.importance === "UNDERSTAND").length },
    };
  });
  return rows;
}
function report(plan: Plan, title: string, extra: string[] = []): string {
  const L: string[] = [`# ${title}`, ""];
  L.push("| Fan | Mavzular | Kichik mavzular | Qaydlar | MUST MEMORIZE | IMPORTANT | UNDERSTAND |", "|---|---:|---:|---:|---:|---:|---:|");
  const rows = stats(plan);
  for (const r of rows) L.push(`| ${r.subject.name} | ${r.topics.length} | ${r.subtopics} | ${r.notes} | ${r.imp.MUST_MEMORIZE} | ${r.imp.IMPORTANT} | ${r.imp.UNDERSTAND} |`);
  L.push(`| **Jami** | **${plan.topics.length}** | **${plan.subtopics.length}** | **${plan.notes.length}** | | | |`, "");
  const fl = (s: string) => plan.flags.filter((f) => f.status === s).length;
  L.push(`Tekshiruv bandlari: **${plan.flags.length}** (UNRESOLVED ${fl("UNRESOLVED")} · MISSING ${fl("MISSING")} · CORRECTED ${fl("CORRECTED")} · INFO ${fl("INFO")})`, "");
  for (const r of rows) {
    L.push(`## ${r.subject.name}`, "", "| Mavzu (id) | Kichik mavzu | Qayd | Tekshiruv |", "|---|---:|---:|---:|");
    for (const x of r.topics) L.push(`| ${x.t.title.replace(/\|/g, "/")} (\`${x.t.id}\`) | ${x.subtopics} | ${x.notes} | ${x.flags} |`);
    L.push("");
  }
  return [...L, ...extra].join("\n");
}

/* ───────── database ───────── */
async function preflight(prisma: PrismaClient, plan: Plan, schema: string, allowForeign: boolean) {
  if (!/^[A-Za-z0-9_]+$/.test(schema)) throw new ImportError(`Unsupported schema name "${schema}".`);
  const names = (await prisma.$queryRaw<{ table_name: string }[]>`SELECT table_name FROM information_schema.tables WHERE table_schema = ${schema} AND table_type = 'BASE TABLE'`).map((t) => t.table_name);
  const missing = ["Subject", ...NOTE_TABLES].filter((n) => !names.includes(n));
  if (missing.length) throw new ImportError(`Tables missing in schema "${schema}": ${missing.join(", ")}.\nApply the migrations first (npm run db:deploy). Nothing was written.`);
  const foreign = names.filter((n) => !OWN_TABLES.has(n));
  const ours = new Set(readdirSync(MIGRATIONS_DIR).filter((d) => statSync(path.join(MIGRATIONS_DIR, d)).isDirectory()));
  let foreignMigrations: string[] = [];
  if (names.includes("_prisma_migrations")) {
    const rows = await prisma.$queryRaw<{ migration_name: string }[]>(Prisma.sql`SELECT migration_name FROM ${Prisma.raw(`"${schema}"."_prisma_migrations"`)}`);
    foreignMigrations = rows.map((r) => r.migration_name).filter((m) => !ours.has(m));
  }
  if ((foreign.length || foreignMigrations.length) && !allowForeign) {
    throw new ImportError(["This database contains objects that do not belong to UniPrep - it may be another project's database:",
      foreign.length ? `  - other tables: ${foreign.slice(0, 15).join(", ")}` : "", foreignMigrations.length ? `  - other migrations: ${foreignMigrations.slice(0, 10).join(", ")}` : "",
      "Nothing was written. Use a separate PostgreSQL database for UniPrep, or re-run with --allow-foreign-tables if you verified this is intentional."].filter(Boolean).join("\n"));
  }
  const problems: string[] = [];
  for (const s of plan.subjects) {
    const clash = await prisma.subject.findFirst({ where: { slug: s.slug, NOT: { id: s.id } }, select: { id: true } });
    if (clash) problems.push(`Subject slug "${s.slug}" is used by "${clash.id}" (expected "${s.id}"). Run the legacy cleanup first (npm run legacy:cleanup) - see README_IMPORT.md.`);
  }
  const bad = await prisma.note.count({ where: { origin: "IMPORTED", id: { in: plan.notes.map((n) => n.id) }, subjectId: { notIn: plan.subjects.map((s) => s.id) } } });
  if (bad) problems.push(`${bad} imported note(s) already exist under a different subject; refusing to move them silently.`);
  if (problems.length) throw new ImportError("Database preflight failed; nothing was written:\n  - " + problems.join("\n  - "));
}

type Tally = Record<"subjects" | "topics" | "subtopics" | "notes" | "flags", { created: number; updated: number; unchanged: number }> & { pruned: { notes: number; flags: number; subtopics: number; topics: number; detachedPersonal: number } };
const newTally = (): Tally => ({ subjects: { created: 0, updated: 0, unchanged: 0 }, topics: { created: 0, updated: 0, unchanged: 0 }, subtopics: { created: 0, updated: 0, unchanged: 0 }, notes: { created: 0, updated: 0, unchanged: 0 }, flags: { created: 0, updated: 0, unchanged: 0 }, pruned: { notes: 0, flags: 0, subtopics: 0, topics: 0, detachedPersonal: 0 } });
const same = (a: Record<string, unknown>, b: Record<string, unknown>) => Object.keys(b).every((k) => a[k] === b[k]);

async function importSubject(tx: Prisma.TransactionClient, plan: Plan, subjectId: string, prune: boolean, t: Tally) {
  const s = plan.subjects.find((x) => x.id === subjectId)!;
  const ex = await tx.subject.findUnique({ where: { id: s.id } });
  if (!ex) { await tx.subject.create({ data: { id: s.id, slug: s.slug, name: s.name, description: s.description, icon: s.icon, color: s.color, order: s.order } }); t.subjects.created++; }
  else if (ex.name !== s.name) { await tx.subject.update({ where: { id: s.id }, data: { name: s.name } }); t.subjects.updated++; } // icon / colour / description are never overwritten
  else t.subjects.unchanged++;

  const topics = plan.topics.filter((x) => x.subjectId === s.id), topicIds = topics.map((x) => x.id);
  const subtopics = plan.subtopics.filter((x) => topicIds.includes(x.topicId)), subIds = subtopics.map((x) => x.id);
  const notes = plan.notes.filter((x) => x.subjectId === s.id), flags = plan.flags.filter((x) => subIds.includes(x.subtopicId));

  const sync = async <R extends { id: string }>(label: keyof Omit<Tally, "pruned">, existing: Record<string, unknown>[], rows: R[], create: (r: R[]) => Promise<unknown>, update: (r: R) => Promise<unknown>, fields: (r: R) => Record<string, unknown>) => {
    const by = new Map(existing.map((e) => [e.id as string, e]));
    const fresh = rows.filter((r) => !by.has(r.id));
    if (fresh.length) await create(fresh);
    t[label].created += fresh.length;
    for (const r of rows) { const e = by.get(r.id); if (!e) continue; if (same(e, fields(r))) t[label].unchanged++; else { await update(r); t[label].updated++; } }
  };

  await sync("topics", await tx.noteTopic.findMany({ where: { id: { in: topicIds } } }), topics, (r) => tx.noteTopic.createMany({ data: r }), (r) => tx.noteTopic.update({ where: { id: r.id }, data: { subjectId: r.subjectId, title: r.title, source: r.source, order: r.order } }), (r) => ({ subjectId: r.subjectId, title: r.title, source: r.source, order: r.order }));
  await sync("subtopics", await tx.noteSubtopic.findMany({ where: { id: { in: subIds } } }), subtopics, (r) => tx.noteSubtopic.createMany({ data: r }), (r) => tx.noteSubtopic.update({ where: { id: r.id }, data: { topicId: r.topicId, title: r.title, order: r.order } }), (r) => ({ topicId: r.topicId, title: r.title, order: r.order }));
  const noteFields = (n: (typeof notes)[number]) => ({ origin: "IMPORTED", subjectId: n.subjectId, topicId: n.topicId, subtopicId: n.subtopicId, title: n.title, content: n.content, contentType: "MARKDOWN", importance: n.importance, source: n.source, order: n.order, searchText: n.searchText });
  await sync("notes", await tx.note.findMany({ where: { id: { in: notes.map((n) => n.id) } } }), notes, (r) => tx.note.createMany({ data: r.map((n) => noteFields(n) as Prisma.NoteCreateManyInput & { id: string }).map((d, i) => ({ ...d, id: r[i].id })) }), (n) => tx.note.update({ where: { id: n.id }, data: noteFields(n) as Prisma.NoteUncheckedUpdateInput }), noteFields);
  const flagFields = (f: (typeof flags)[number]) => ({ subtopicId: f.subtopicId, listNo: f.listNo, status: f.status, text: f.text, resolution: f.resolution, source: f.source, order: f.order });
  await sync("flags", await tx.noteFlag.findMany({ where: { id: { in: flags.map((f) => f.id) } } }), flags, (r) => tx.noteFlag.createMany({ data: r.map((f) => ({ id: f.id, ...flagFields(f) })) }), (f) => tx.noteFlag.update({ where: { id: f.id }, data: flagFields(f) }), flagFields);

  if (prune) {
    // Strictly limited to rows owned by the import: IMPORTED notes, and structure rows of this subject that are gone from the archive.
    t.pruned.notes += (await tx.note.deleteMany({ where: { origin: "IMPORTED", subjectId: s.id, id: { notIn: notes.map((n) => n.id) } } })).count;
    const staleSub = await tx.noteSubtopic.findMany({ where: { topic: { subjectId: s.id }, id: { notIn: subIds } }, select: { id: true } });
    t.pruned.flags += (await tx.noteFlag.deleteMany({ where: { subtopicId: { in: staleSub.map((x) => x.id) } } })).count + (await tx.noteFlag.deleteMany({ where: { subtopic: { topic: { subjectId: s.id } }, id: { notIn: flags.map((f) => f.id) } } })).count;
    t.pruned.subtopics += (await tx.noteSubtopic.deleteMany({ where: { id: { in: staleSub.map((x) => x.id) } } })).count;
    const staleTopics = await tx.noteTopic.findMany({ where: { subjectId: s.id, id: { notIn: topicIds } }, select: { id: true } });
    t.pruned.detachedPersonal += await tx.note.count({ where: { origin: "USER", topicId: { in: staleTopics.map((x) => x.id) } } }); // FK is SET NULL: personal notes are kept
    t.pruned.topics += (await tx.noteTopic.deleteMany({ where: { id: { in: staleTopics.map((x) => x.id) } } })).count;
  }
}

async function verify(prisma: PrismaClient, plan: Plan, questionsBefore: number): Promise<string[]> {
  const p: string[] = [];
  const subjectIds = plan.subjects.map((s) => s.id);
  const cnt = { topics: await prisma.noteTopic.count({ where: { subjectId: { in: subjectIds } } }), subtopics: await prisma.noteSubtopic.count({ where: { topic: { subjectId: { in: subjectIds } } } }), notes: await prisma.note.count({ where: { origin: "IMPORTED" } }), flags: await prisma.noteFlag.count() };
  if (cnt.topics !== plan.topics.length) p.push(`topics: DB ${cnt.topics} != archive ${plan.topics.length}`);
  if (cnt.subtopics !== plan.subtopics.length) p.push(`subtopics: DB ${cnt.subtopics} != archive ${plan.subtopics.length}`);
  if (cnt.notes !== plan.notes.length) p.push(`imported notes: DB ${cnt.notes} != archive ${plan.notes.length}`);
  if (cnt.flags !== plan.flags.length) p.push(`flags: DB ${cnt.flags} != archive ${plan.flags.length}`);
  const rows = await prisma.note.findMany({ where: { origin: "IMPORTED" }, select: { id: true, content: true, title: true, importance: true, subjectId: true } });
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const n of plan.notes) { const r = byId.get(n.id); if (!r) { p.push(`missing note ${n.id}`); continue; } if (r.content !== n.content || r.title !== n.title || r.importance !== n.importance) p.push(`note ${n.id}: stored content differs from the archive`); }
  if (await prisma.question.count() !== questionsBefore) p.push("Question count changed during the import (it must never be touched)");
  return p;
}

async function main() {
  const { plan, errors, examples } = loadPlan();
  if (errors.length) { console.error(`\n✖ Validation failed with ${errors.length} error(s). The database was NOT touched.\n`); errors.slice(0, 40).forEach((e) => console.error("  - " + e)); process.exitCode = 1; return; }
  console.log("✔ Archive validated (no database connection was opened).");
  console.log(`  Python examples executed in QA: ${examples.matching}/${examples.total} match their stated output.`);
  if (process.argv.includes("--validate-only")) { console.log("\n" + report(plan, "Import preview")); return; }

  const url = process.env.DATABASE_URL;
  if (!url) throw new ImportError("DATABASE_URL is not set.");
  const target = parseDatabaseUrl(url);
  console.log("\nImport target (password hidden):\n" + describeTarget(target));
  if (arg("confirm-db") !== target.database) throw new ImportError(`\nSafety stop: confirm the target database explicitly.\nVerify the target above, make a backup, then run:\n  npm run notes:import -- --confirm-db=${target.database}\nNothing was written.`);

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: pgConnectionString(url) }, { schema: target.schema }) });
  try {
    await prisma.$connect();
    await preflight(prisma, plan, target.schema, arg("allow-foreign-tables") === "true");
    const questionsBefore = await prisma.question.count();
    const tally = newTally(); const prune = arg("no-prune") !== "true";
    for (const s of plan.subjects) { await prisma.$transaction((tx) => importSubject(tx, plan, s.id, prune, tally), { timeout: 120_000, maxWait: 20_000 }); console.log(`  ✓ ${s.name}`); }
    const problems = await verify(prisma, plan, questionsBefore);
    if (problems.length) throw new Error("Post-import verification failed:\n  - " + problems.slice(0, 30).join("\n  - "));
    const personal = await prisma.note.count({ where: { origin: "USER" } });
    const line = (l: string, x: { created: number; updated: number; unchanged: number }) => `  ${l.padEnd(11)} created ${String(x.created).padStart(4)} · updated ${String(x.updated).padStart(4)} · unchanged ${String(x.unchanged).padStart(4)}`;
    const summary = [line("Subjects", tally.subjects), line("Topics", tally.topics), line("Subtopics", tally.subtopics), line("Notes", tally.notes), line("Flags", tally.flags),
      `  Pruned (imported rows no longer in the archive): notes ${tally.pruned.notes} · flags ${tally.pruned.flags} · subtopics ${tally.pruned.subtopics} · topics ${tally.pruned.topics}${prune ? "" : "  (--no-prune)"}`,
      `  Personal notes untouched: ${personal} (detached from removed topics: ${tally.pruned.detachedPersonal})`, `  Question rows untouched: ${questionsBefore}`,
      "  Post-import verification passed (counts, titles, content, importance, question table unchanged)."];
    console.log("\n" + report(plan, "Import complete") + "\n" + summary.join("\n"));
    const out = arg("report"); if (out) { writeFileSync(out, report(plan, "UniPrep Notes — import report", ["", "```", ...summary, "```", ""]), "utf8"); console.log(`\nReport written to ${out}`); }
  } finally { await prisma.$disconnect(); }
}

main().catch((e) => { console.error(e instanceof ImportError ? `\n✖ ${e.message}` : e); process.exitCode = 1; });
