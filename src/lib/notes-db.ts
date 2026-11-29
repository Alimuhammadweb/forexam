import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { excerpt, makeSearchText, searchTokens } from "@/lib/note-text";
import type { FlagInfo, Note, NoteFlagStatusKey, NoteImportanceKey, NoteInput, NoteSort, NoteSummary, NotesTree, TopicReader } from "@/lib/note-types";
import type { LocalNoteInput } from "@/lib/note-validation";

export const PERSONAL_NOTES_MAX = 1000;
export class NoteError extends Error { constructor(public status: number, message: string) { super(message); } }

type Row = Prisma.NoteGetPayload<{ include: { topic: { select: { title: true } }; subtopic: { select: { title: true } } } }>;
const include = { topic: { select: { title: true } }, subtopic: { select: { title: true } } } as const;
const iso = (d: Date) => d.toISOString();

function toNote(r: Row): Note {
  return {
    id: r.id, origin: r.origin, title: r.title, content: r.content, contentType: r.contentType, importance: r.importance, source: r.source, order: r.order,
    subjectId: r.subjectId, topicId: r.topicId, subtopicId: r.subtopicId, topicTitle: r.topic?.title ?? null, subtopicTitle: r.subtopic?.title ?? null,
    createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt),
  };
}
const toSummary = (r: Row): NoteSummary => { const { content, contentType: _c, order: _o, ...rest } = toNote(r); return { ...rest, excerpt: excerpt(content) }; };
const toFlag = (f: { id: string; listNo: number | null; status: NoteFlagStatusKey; text: string; resolution: string | null; source: string | null }): FlagInfo =>
  ({ id: f.id, listNo: f.listNo, status: f.status, text: f.text, resolution: f.resolution, source: f.source });

/* ───────── navigation tree ───────── */
export async function getNotesTree(): Promise<NotesTree> {
  const db = getDb();
  const [subjects, topics, grouped, subtopics, flagGroups] = await Promise.all([
    db.subject.findMany({ where: { noteTopics: { some: {} } }, orderBy: { order: "asc" }, select: { id: true, name: true, color: true, icon: true } }),
    db.noteTopic.findMany({ orderBy: [{ subjectId: "asc" }, { order: "asc" }], select: { id: true, title: true, subjectId: true } }),
    db.note.groupBy({ by: ["subjectId", "topicId", "origin"], _count: { _all: true } }),
    db.noteSubtopic.findMany({ select: { id: true, topicId: true } }),
    db.noteFlag.groupBy({ by: ["subtopicId"], _count: { _all: true } }),
  ]);
  const topicOfSub = new Map(subtopics.map((s) => [s.id, s.topicId]));
  const flagsByTopic = new Map<string, number>();
  for (const g of flagGroups) { const t = topicOfSub.get(g.subtopicId); if (t) flagsByTopic.set(t, (flagsByTopic.get(t) ?? 0) + g._count._all); }
  const imported = new Map<string, number>(), personalT = new Map<string, number>(), personalS = new Map<string, number>(), importedS = new Map<string, number>();
  let personalNone = 0, totalImported = 0, totalPersonal = 0;
  for (const g of grouped) {
    const n = g._count._all;
    if (g.origin === "IMPORTED") { totalImported += n; if (g.topicId) imported.set(g.topicId, (imported.get(g.topicId) ?? 0) + n); if (g.subjectId) importedS.set(g.subjectId, (importedS.get(g.subjectId) ?? 0) + n); }
    else { totalPersonal += n; if (g.topicId) personalT.set(g.topicId, (personalT.get(g.topicId) ?? 0) + n); if (g.subjectId) personalS.set(g.subjectId, (personalS.get(g.subjectId) ?? 0) + n); else personalNone += n; }
  }
  return {
    subjects: subjects.map((s) => ({
      ...s, noteCount: importedS.get(s.id) ?? 0, personalCount: personalS.get(s.id) ?? 0,
      topics: topics.filter((t) => t.subjectId === s.id).map((t) => ({ id: t.id, title: t.title, noteCount: imported.get(t.id) ?? 0, flagCount: flagsByTopic.get(t.id) ?? 0, personalCount: personalT.get(t.id) ?? 0 })),
    })),
    personalWithoutSubject: personalNone, totalImported, totalPersonal,
  };
}

/* ───────── list / search ───────── */
export interface ListParams { subjectId?: string; topicId?: string; subtopicId?: string; importance?: NoteImportanceKey; origin?: "IMPORTED" | "USER"; q?: string; sort: NoteSort; limit: number; offset: number }

export async function listNotes(p: ListParams): Promise<{ notes: NoteSummary[]; total: number }> {
  const where: Prisma.NoteWhereInput = {
    ...(p.subjectId === "none" ? { subjectId: null } : p.subjectId ? { subjectId: p.subjectId } : {}),
    ...(p.topicId ? { topicId: p.topicId } : {}), ...(p.subtopicId ? { subtopicId: p.subtopicId } : {}),
    ...(p.importance ? { importance: p.importance } : {}), ...(p.origin ? { origin: p.origin } : {}),
    ...(p.q ? { AND: searchTokens(p.q).map((t) => ({ searchText: { contains: t } })) } : {}),
  };
  const orderBy: Prisma.NoteOrderByWithRelationInput[] = p.sort === "newest" ? [{ createdAt: "desc" }, { id: "asc" }] : p.sort === "oldest" ? [{ createdAt: "asc" }, { id: "asc" }]
    : p.sort === "title" ? [{ title: "asc" }, { id: "asc" }] : [{ origin: "desc" }, { subjectId: "asc" }, { topic: { order: "asc" } }, { subtopic: { order: "asc" } }, { order: "asc" }, { createdAt: "desc" }];
  const db = getDb();
  const [rows, total] = await Promise.all([db.note.findMany({ where, orderBy, include, take: p.limit, skip: p.offset }), db.note.count({ where })]);
  return { notes: rows.map(toSummary), total };
}

export async function getNote(id: string): Promise<{ note: Note; flags: FlagInfo[] } | null> {
  const db = getDb();
  const r = await db.note.findUnique({ where: { id }, include });
  if (!r) return null;
  const flags = r.subtopicId ? await db.noteFlag.findMany({ where: { subtopicId: r.subtopicId }, orderBy: { order: "asc" } }) : [];
  return { note: toNote(r), flags: flags.map(toFlag) };
}

/** Whole chapter for comfortable reading: subtopics in order, each with its notes and verification flags. */
export async function getTopicReader(topicId: string, importance?: NoteImportanceKey): Promise<TopicReader | null> {
  const t = await getDb().noteTopic.findUnique({
    where: { id: topicId },
    include: { subtopics: { orderBy: { order: "asc" }, include: { flags: { orderBy: { order: "asc" } }, notes: { where: importance ? { importance } : undefined, orderBy: { order: "asc" }, include } } } },
  });
  if (!t) return null;
  return { id: t.id, title: t.title, source: t.source, subjectId: t.subjectId, subtopics: t.subtopics.map((s) => ({ id: s.id, title: s.title, notes: s.notes.map(toNote), flags: s.flags.map(toFlag) })) };
}

export async function listFlags(p: { subjectId?: string; topicId?: string; status?: NoteFlagStatusKey }) {
  const rows = await getDb().noteFlag.findMany({
    where: { ...(p.status ? { status: p.status } : {}), subtopic: { ...(p.topicId ? { topicId: p.topicId } : {}), ...(p.subjectId ? { topic: { subjectId: p.subjectId } } : {}) } },
    orderBy: { listNo: "asc" }, include: { subtopic: { select: { id: true, title: true, topic: { select: { id: true, title: true, subjectId: true } } } } },
  });
  return rows.map((f) => ({ ...toFlag(f), subtopicId: f.subtopic.id, subtopicTitle: f.subtopic.title, topicId: f.subtopic.topic.id, topicTitle: f.subtopic.topic.title, subjectId: f.subtopic.topic.subjectId }));
}

/* ───────── personal notes (origin = USER) ───────── */
async function checkRefs(i: NoteInput): Promise<{ subjectId: string | null; topicId: string | null }> {
  const db = getDb();
  let subjectId = i.subjectId, topicId = i.topicId;
  if (subjectId && !(await db.subject.findUnique({ where: { id: subjectId }, select: { id: true } }))) throw new NoteError(400, "Tanlangan fan topilmadi.");
  if (topicId) {
    const t = await db.noteTopic.findUnique({ where: { id: topicId }, select: { subjectId: true } });
    if (!t) throw new NoteError(400, "Tanlangan mavzu topilmadi.");
    if (subjectId && t.subjectId !== subjectId) throw new NoteError(400, "Mavzu tanlangan fanga tegishli emas.");
    subjectId = t.subjectId;
  }
  return { subjectId, topicId };
}

export async function createNote(i: NoteInput): Promise<Note> {
  const db = getDb();
  if ((await db.note.count({ where: { origin: "USER" } })) >= PERSONAL_NOTES_MAX) throw new NoteError(409, `Shaxsiy qaydlar soni ${PERSONAL_NOTES_MAX} tadan oshmasligi kerak.`);
  const refs = await checkRefs(i);
  const r = await db.note.create({ data: { id: `u_${randomUUID()}`, origin: "USER", ...refs, title: i.title, content: i.content, contentType: "MARKDOWN", importance: i.importance, searchText: makeSearchText(i.title, i.content) }, include });
  return toNote(r);
}

export async function updateNote(id: string, i: NoteInput): Promise<Note> {
  const db = getDb();
  const cur = await db.note.findUnique({ where: { id }, select: { origin: true, title: true, content: true, subjectId: true, topicId: true, importance: true } });
  if (!cur) throw new NoteError(404, "Bu qayd topilmadi. U boshqa oynada o‘chirilgan bo‘lishi mumkin.");
  if (cur.origin !== "USER") throw new NoteError(403, "Tayyor o‘quv qaydlarini tahrirlab bo‘lmaydi. Ular import orqali yangilanadi.");
  const refs = await checkRefs(i);
  const changed = cur.title !== i.title || cur.content !== i.content || cur.subjectId !== refs.subjectId || cur.topicId !== refs.topicId || cur.importance !== i.importance;
  const r = changed
    ? await db.note.update({ where: { id }, data: { ...refs, title: i.title, content: i.content, importance: i.importance, searchText: makeSearchText(i.title, i.content) }, include })
    : await db.note.findUniqueOrThrow({ where: { id }, include });
  return toNote(r);
}

export async function deleteNote(id: string): Promise<void> {
  const db = getDb();
  const cur = await db.note.findUnique({ where: { id }, select: { origin: true } });
  if (!cur) return; // already gone: deleting is idempotent
  if (cur.origin !== "USER") throw new NoteError(403, "Tayyor o‘quv qaydlarini o‘chirib bo‘lmaydi.");
  await db.note.deleteMany({ where: { id, origin: "USER" } });
}

/** One-time move of notes from the old browser storage. Idempotent: ids are `local-<old id>`; existing ones are skipped. */
export async function importLocalNotes(list: LocalNoteInput[]): Promise<{ imported: number; alreadyThere: number }> {
  const db = getDb();
  const subjects = new Set((await db.subject.findMany({ select: { id: true } })).map((s) => s.id));
  const ids = list.map((n) => `local-${n.id}`);
  const existing = new Set((await db.note.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((n) => n.id));
  const fresh = list.filter((n) => !existing.has(`local-${n.id}`));
  if ((await db.note.count({ where: { origin: "USER" } })) + fresh.length > PERSONAL_NOTES_MAX) throw new NoteError(409, `Shaxsiy qaydlar soni ${PERSONAL_NOTES_MAX} tadan oshmasligi kerak.`);
  if (fresh.length) await db.note.createMany({ data: fresh.map((n) => ({ id: `local-${n.id}`, origin: "USER" as const, subjectId: n.subjectId && subjects.has(n.subjectId) ? n.subjectId : null, title: n.title, content: n.content, contentType: "MARKDOWN" as const, searchText: makeSearchText(n.title, n.content), createdAt: new Date(n.createdAt), updatedAt: new Date(n.updatedAt) })), skipDuplicates: true });
  return { imported: fresh.length, alreadyThere: list.length - fresh.length };
}
