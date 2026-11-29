/**
 * Full-stack Notes test against a REAL server + PostgreSQL. Never run against a real database:
 * the database name must end with "_test".
 *
 *   createdb uniprep_test && DATABASE_URL=postgresql://…/uniprep_test npm run db:deploy
 *   DATABASE_URL=… npm run notes:import -- --confirm-db=uniprep_test
 *   DATABASE_URL=… npm run build && npx next start -p 3100 &        # then:
 *   BASE_URL=http://localhost:3100 DATABASE_URL=… npm run test:notes:db
 */
import "dotenv/config";
import { execFileSync } from "node:child_process";
import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const URL_ = process.env.DATABASE_URL ?? "";
const dbName = new URL(URL_.replace(/^postgres(ql)?:/, "http:")).pathname.slice(1);
if (!dbName.endsWith("_test")) { console.error(`Refusing to run: database "${dbName}" does not end with _test`); process.exit(2); }
const pool = new pg.Pool({ connectionString: URL_.split("?")[0] });
const db = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await pool.query(sql, p)).rows as T[];
const num = async (sql: string, p: unknown[] = []) => Number((await db<{ n: string }>(sql, p))[0].n);
const api = async (path: string, init?: RequestInit) => { const r = await fetch(BASE + path, { ...init, headers: { "Content-Type": "application/json" } }); return { status: r.status, body: (await r.json()) as any }; };
const list = (qs: string) => api(`/api/notes?${qs}`);

const quizBefore = { questions: 0, options: 0, exams: 0, topics: 0 };
test("setup: remember quiz tables", async () => {
  quizBefore.questions = await num(`select count(*) n from "Question"`); quizBefore.options = await num(`select count(*) n from "AnswerOption"`);
  quizBefore.exams = await num(`select count(*) n from "Exam"`); quizBefore.topics = await num(`select count(*) n from "Topic"`);
});

test("imported content is stored in PostgreSQL with the right hierarchy", async () => {
  assert.equal(await num(`select count(*) n from "Note" where origin='IMPORTED'`), 442);
  assert.equal(await num(`select count(*) n from "NoteTopic"`), 42);
  assert.equal(await num(`select count(*) n from "NoteSubtopic"`), 167);
  assert.equal(await num(`select count(*) n from "NoteFlag"`), 130);
  const per = await db<{ id: string; t: string; n: string }>(`select s.id, count(distinct t.id) t, (select count(*) from "Note" n where n."subjectId"=s.id and n.origin='IMPORTED') n from "Subject" s join "NoteTopic" t on t."subjectId"=s.id group by s.id order by s.id`);
  assert.deepEqual(per.map((r) => [r.id, Number(r.t), Number(r.n)]), [["s-artificial-intelligence", 10, 127], ["s-business-communication", 11, 85], ["s-history", 10, 96], ["s-introduction-to-programming", 11, 134]]);
  assert.equal(await num(`select count(*) n from "Note" n join "NoteSubtopic" s on s.id=n."subtopicId" where s."topicId" <> n."topicId"`), 0, "note/subtopic/topic consistent");
});

test("tree API: subjects → topics with counts", async () => {
  const { status, body } = await api("/api/notes/tree");
  assert.equal(status, 200); assert.equal(body.subjects.length, 4); assert.equal(body.totalImported, 442);
  assert.equal(body.subjects.reduce((n: number, s: any) => n + s.topics.length, 0), 42);
  assert.equal(body.subjects.find((s: any) => s.id === "s-history").noteCount, 96);
});

test("filter by subject, topic and importance; sorting", async () => {
  assert.equal((await list("subjectId=s-history&limit=500")).body.total, 96);
  assert.equal((await list("topicId=tarix-01&limit=500")).body.total, 12);
  assert.equal((await list("importance=MUST_MEMORIZE&origin=IMPORTED&limit=1")).body.total, 266);
  assert.equal((await list("subjectId=s-introduction-to-programming&importance=UNDERSTAND&limit=1")).body.total, 0);
  const byTitle = (await list("subjectId=s-history&sort=title&limit=500")).body.notes.map((n: any) => n.title as string);
  const dbTitles = (await db<{ title: string }>(`select title from "Note" where "subjectId"='s-history' order by title, id`)).map((r) => r.title);
  assert.deepEqual(byTitle, dbTitles, "sort=title matches ORDER BY title");
  const newest = (await list("subjectId=s-history&sort=newest&limit=2")).body.notes, oldest = (await list("subjectId=s-history&sort=oldest&limit=2")).body.notes;
  assert.ok(newest.length === 2 && oldest.length === 2);
  const ord = (await list("topicId=tarix-01&limit=100")).body.notes;
  assert.equal(ord[0].importance, "MUST_MEMORIZE"); assert.ok(ord.every((n: any) => n.excerpt.length > 0 && n.content === undefined), "list has excerpts, not full content");
  assert.equal((await list("sort=bogus")).status, 400); assert.equal((await list("importance=NOPE")).status, 400); assert.equal((await list("limit=9999")).status, 400);
});

test("search by title and content, apostrophe/case insensitive", async () => {
  const a = (await list("q=O%CA%BBzbekiston&limit=1")).body.total, b = (await list("q=o%27zbekiston&limit=1")).body.total, c = (await list("q=O%E2%80%98ZBEKISTON&limit=1")).body.total;
  assert.ok(a > 10); assert.equal(a, b); assert.equal(a, c);
  assert.ok((await list("q=for%20sikli&subjectId=s-introduction-to-programming&limit=5")).body.notes.some((n: any) => /for/i.test(n.title)), "title hit");
  assert.ok((await list("q=IndentationError&limit=1")).body.total >= 1, "content hit");
  assert.equal((await list("q=zzzxqj&limit=1")).body.total, 0);
  assert.equal((await list("q=range%20items&subjectId=s-history&limit=1")).body.total, 0, "subject filter combines with search");
});

test("chapter reader returns subtopics in order with notes and flags", async () => {
  const { status, body } = await api("/api/notes/topic/tarix-01");
  assert.equal(status, 200); assert.equal(body.topic.subtopics.length, 5);
  assert.equal(body.topic.subtopics.reduce((n: number, s: any) => n + s.notes.length, 0), 12);
  assert.equal(body.topic.subtopics.reduce((n: number, s: any) => n + s.flags.length, 0), 4);
  assert.equal((await api("/api/notes/topic/nope")).status, 404);
  assert.equal((await api("/api/notes/topic/tarix-01?importance=BAD")).status, 400);
});

test("Python indentation survives the round trip through PostgreSQL and the API", async () => {
  const { body } = await api("/api/notes/prog-01-001");
  assert.match(body.note.content, /```python\nfor <o.zgaruvchi> in <iterable>:\n    sikl tanasi\n```/);
  assert.match(body.note.content, /for movie in movies:\n    print\(f"/);
  const row = (await db<{ content: string }>(`select content from "Note" where id='prog-01-001'`))[0];
  assert.ok(row.content.includes("\n    print(f\""));
});

test("verification flags are stored and exposed (130, none are notes)", async () => {
  const { body } = await api("/api/notes/flags");
  assert.equal(body.flags.length, 130);
  const c: Record<string, number> = {}; for (const f of body.flags) c[f.status] = (c[f.status] ?? 0) + 1;
  assert.deepEqual(c, { UNRESOLVED: 31, MISSING: 42, CORRECTED: 11, INFO: 46 });
  assert.equal((await api("/api/notes/flags?status=UNRESOLVED&subjectId=s-history")).body.flags.every((f: any) => f.subjectId === "s-history" && f.status === "UNRESOLVED"), true);
  assert.equal((await api("/api/notes/flags?status=X")).status, 400);
  assert.equal(await num(`select count(*) n from "Note" where title ilike '%tekshiruv ro%'`), 0);
});

let created: any;
test("CRUD of personal notes", async () => {
  assert.equal((await api("/api/notes", { method: "POST", body: JSON.stringify({ title: "", content: " " }) })).status, 400);
  assert.equal((await api("/api/notes", { method: "POST", body: "{bad json" })).status, 400);
  assert.equal((await api("/api/notes", { method: "POST", body: JSON.stringify({ title: "x", content: "y", subjectId: "nope" }) })).status, 400);
  assert.equal((await api("/api/notes", { method: "POST", body: JSON.stringify({ title: "x", content: "y", subjectId: "s-history", topicId: "prog-01" }) })).status, 400, "topic of another subject");
  const r = await api("/api/notes", { method: "POST", body: JSON.stringify({ title: "Mening qaydim", content: "Zebra123 **muhim**\n\n```python\nprint(1)\n```", subjectId: "s-introduction-to-programming", topicId: "prog-01", importance: "IMPORTANT" }) });
  assert.equal(r.status, 201); created = r.body.note;
  assert.equal(created.origin, "USER"); assert.equal(created.subjectId, "s-introduction-to-programming");
  assert.equal(await num(`select count(*) n from "Note" where id=$1 and origin='USER'`, [created.id]), 1, "persisted in PostgreSQL");
  assert.equal((await list("q=zebra123&limit=5")).body.notes[0].id, created.id, "found by content");
  assert.equal((await list("origin=USER&topicId=prog-01&limit=5")).body.total, 1);
  const up = await api(`/api/notes/${created.id}`, { method: "PATCH", body: JSON.stringify({ title: "Yangilangan", content: "Yangi matn Qwerty987", subjectId: null, topicId: null, importance: null }) });
  assert.equal(up.status, 200); assert.equal(up.body.note.title, "Yangilangan"); assert.equal(up.body.note.subjectId, null);
  assert.equal((await list("q=zebra123&limit=5")).body.total, 0, "old content no longer found");
  assert.equal((await list("q=qwerty987&limit=5")).body.total, 1);
  assert.equal((await api("/api/notes/does-not-exist", { method: "PATCH", body: JSON.stringify({ title: "a", content: "b" }) })).status, 404);
});

test("imported notes are read-only on the server", async () => {
  const p = await api("/api/notes/prog-01-001", { method: "PATCH", body: JSON.stringify({ title: "hacked", content: "x" }) });
  assert.equal(p.status, 403);
  assert.equal((await api("/api/notes/prog-01-001", { method: "DELETE" })).status, 403);
  assert.equal(await num(`select count(*) n from "Note" where id='prog-01-001' and title <> 'hacked'`), 1);
});

test("import of old browser notes is idempotent", async () => {
  const now = new Date("2026-01-02T03:04:05Z").toISOString();
  const payload = { notes: [{ id: "abc-1", title: "Eski qayd", content: "Brauzerdan", subjectId: "sub-math-gone", createdAt: now, updatedAt: now }, { id: "abc-2", title: "Ikkinchi", content: "x", subjectId: "s-history", createdAt: now, updatedAt: now }] };
  const a = await api("/api/notes/import-local", { method: "POST", body: JSON.stringify(payload) });
  const b = await api("/api/notes/import-local", { method: "POST", body: JSON.stringify(payload) });
  assert.deepEqual([a.body.imported, a.body.alreadyThere, b.body.imported, b.body.alreadyThere], [2, 0, 0, 2]);
  const r = await db<{ subjectId: string | null; createdAt: Date }>(`select "subjectId","createdAt" from "Note" where id='local-abc-1'`);
  assert.equal(r[0].subjectId, null, "unknown subject detached, note kept"); assert.equal(r[0].createdAt.toISOString(), now);
  assert.equal((await api("/api/notes/import-local", { method: "POST", body: JSON.stringify({ notes: "x" }) })).status, 400);
});

test("re-running the import keeps personal notes and creates no duplicates", async () => {
  const personalBefore = await num(`select count(*) n from "Note" where origin='USER'`);
  const out = execFileSync("npx", ["tsx", "prisma/seed-notes.ts", `--confirm-db=${dbName}`], { env: { ...process.env }, encoding: "utf8" });
  assert.match(out, /Notes\s+created\s+0 · updated\s+0 · unchanged\s+442/);
  assert.equal(await num(`select count(*) n from "Note" where origin='USER'`), personalBefore);
  assert.equal(await num(`select count(*) n from "Note" where origin='IMPORTED'`), 442);
  assert.equal(await num(`select count(*) n from "Note" where id=$1`, [created.id]), 1);
});

test("import updates changed notes and prunes only imported rows that left the archive", async () => {
  await db(`update "Note" set content='TAMPERED' where id='tarix-01-t-001'`);
  await db(`insert into "Note"(id,origin,title,content,"subjectId","topicId","subtopicId","updatedAt") select 'stale-imported','IMPORTED','Eski','x',"subjectId","topicId","subtopicId",now() from "Note" where id='tarix-01-t-001'`);
  const out = execFileSync("npx", ["tsx", "prisma/seed-notes.ts", `--confirm-db=${dbName}`], { env: { ...process.env }, encoding: "utf8" });
  assert.match(out, /Notes\s+created\s+0 · updated\s+1 · unchanged\s+441/); assert.match(out, /notes 1 ·/);
  assert.notEqual((await db<{ content: string }>(`select content from "Note" where id='tarix-01-t-001'`))[0].content, "TAMPERED");
  assert.equal(await num(`select count(*) n from "Note" where id='stale-imported'`), 0);
  assert.equal(await num(`select count(*) n from "Note" where id=$1`, [created.id]), 1, "personal note untouched");
});

test("delete personal notes; deleting twice is harmless", async () => {
  assert.equal((await api(`/api/notes/${created.id}`, { method: "DELETE" })).status, 200);
  assert.equal((await api(`/api/notes/${created.id}`)).status, 404);
  assert.equal((await api(`/api/notes/${created.id}`, { method: "DELETE" })).status, 200);
  for (const id of ["local-abc-1", "local-abc-2"]) await api(`/api/notes/${id}`, { method: "DELETE" });
  assert.equal(await num(`select count(*) n from "Note" where origin='USER' and id like 'local-abc%'`), 0);
});

test("no quiz/exam records were created or changed by the notes import", async () => {
  assert.equal(await num(`select count(*) n from "Question"`), quizBefore.questions);
  assert.equal(await num(`select count(*) n from "AnswerOption"`), quizBefore.options);
  assert.equal(await num(`select count(*) n from "Exam"`), quizBefore.exams);
  assert.equal(await num(`select count(*) n from "Topic"`), quizBefore.topics);
  assert.equal(await num(`select count(*) n from "Question" where id like 'tarix-%' or id like 'prog-%' or id like 'biz-%' or id like 'ai-%'`), 0);
});

test.after(async () => { await pool.end(); });
