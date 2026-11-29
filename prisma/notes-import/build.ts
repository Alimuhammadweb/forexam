/**
 * Pure transformation: study-archive JSON  ->  database records. No I/O, no database access (unit-testable).
 *
 * Granularity (see README_IMPORT.md):
 *   - every `concept` item (Python)         -> its own note (title = concept name)
 *   - every `table` item                    -> its own note (title = table title)
 *   - `note` + `date` items of one subtopic -> one note per importance level (title = subtopic title)
 *   - `flag` items                          -> NoteFlag rows of the subtopic (verification list), never ordinary notes
 */
import { makeSearchText } from "../../src/lib/note-text";

export type Level = "MUST MEMORIZE" | "IMPORTANT" | "UNDERSTAND" | "FLAG";
export type Importance = "MUST_MEMORIZE" | "IMPORTANT" | "UNDERSTAND";
export type FlagStatus = "UNRESOLVED" | "MISSING" | "CORRECTED" | "INFO";

export interface ArchiveItem {
  id: string; type: "note" | "date" | "table" | "concept" | "flag"; level: Level; source?: string; content?: string;
  date?: string; significance?: string; figures?: string[]; title?: string; headers?: string[]; rows?: string[][];
  name?: string; definition?: string; syntax?: string; explanation?: string; code?: string; output?: string;
  common_mistakes?: string[]; notes?: string[]; examples?: { code: string; output: string }[];
}
export interface ArchiveSubtopic { subtopic: string; items: ArchiveItem[] }
export interface ArchiveTopic { topic_id: string; topic: string; source?: string; subtopics: ArchiveSubtopic[] }
export interface ArchiveSubject { subject_id: string; subject: string; topics: ArchiveTopic[] }
export interface Archive { meta: Record<string, unknown>; subjects: ArchiveSubject[]; verification_list: { issue: string; topic_id: string; subtopic: string; source?: string }[] }
export interface FlagReview { status: FlagStatus; resolution?: string; verifiedBy?: string }

/** Archive subject -> existing UniPrep subject row (ids/slugs are the ones the quiz module already uses). */
export const SUBJECT_MAP: Record<string, { id: string; slug: string; name: string; icon: string; color: string; order: number; description: string }> = {
  tarix: { id: "s-history", slug: "history", name: "O‘zbekistonning eng yangi tarixi", icon: "landmark", color: "amber", order: 1, description: "O‘zbekiston tarixi: qadimgi davlatlardan mustaqillikkacha" },
  biznes: { id: "s-business-communication", slug: "business-communication", name: "Biznesda muloqot ko‘nikmalari", icon: "messages", color: "emerald", order: 2, description: "Ish muloqoti, taqdimot va hujjatlar bilan ishlash" },
  ai: { id: "s-artificial-intelligence", slug: "artificial-intelligence", name: "Sun’iy intellekt asoslari", icon: "brain", color: "violet", order: 3, description: "Generativ AI, prompt yozish va mas’uliyatli foydalanish" },
  dasturlash: { id: "s-introduction-to-programming", slug: "introduction-to-programming", name: "Dasturlashga kirish (Python)", icon: "code", color: "blue", order: 4, description: "Python asoslari: ma’lumot turlari, sikllar, funksiyalar va to‘plamlar" },
};

export const LEVEL_TO_IMPORTANCE: Record<string, Importance> = { "MUST MEMORIZE": "MUST_MEMORIZE", IMPORTANT: "IMPORTANT", UNDERSTAND: "UNDERSTAND" };
const RANK: Record<Importance, number> = { MUST_MEMORIZE: 0, IMPORTANT: 1, UNDERSTAND: 2 };
const KEY: Record<Importance, string> = { MUST_MEMORIZE: "must", IMPORTANT: "important", UNDERSTAND: "understand" };

export interface PlanNote { id: string; subjectId: string; topicId: string; subtopicId: string; title: string; content: string; importance: Importance; source: string; order: number; searchText: string; itemIds: string[] }
export interface PlanSubtopic { id: string; topicId: string; title: string; order: number }
export interface PlanTopic { id: string; subjectId: string; title: string; source: string | null; order: number }
export interface PlanFlag { id: string; subtopicId: string; listNo: number; status: FlagStatus; text: string; resolution: string | null; source: string | null; order: number }
export interface Plan { subjects: (typeof SUBJECT_MAP)[string][]; topics: PlanTopic[]; subtopics: PlanSubtopic[]; notes: PlanNote[]; flags: PlanFlag[] }

/* ---------- Markdown helpers ---------- */
/** Escapes Markdown syntax in plain source text so it is displayed exactly as written. */
export function escapeMd(t: string): string {
  return t.replace(/\r\n?/g, "\n").replace(/[\\`*_<>\[\]|]/g, (m) => `\\${m}`).replace(/^(\s*)([#+-]|\d+[.)])(\s)/gm, "$1\\$2$3").replace(/\n/g, "  \n");
}
const cell = (t: string | undefined | null) => escapeMd(String(t ?? "")).replace(/\s*\n\s*/g, " ").trim();
/** Fenced block that can never be closed by its own content. */
export function fence(code: string, lang: string): string {
  const body = code.replace(/\r\n?/g, "\n").replace(/\n+$/, "");
  const longest = Math.max(2, ...(body.match(/`+/g) ?? []).map((s) => s.length));
  const f = "`".repeat(longest + 1);
  return `${f}${lang}\n${body}\n${f}`;
}
function mdTable(headers: string[], rows: string[][]): string {
  const keep = headers.map((_, i) => rows.some((r) => String(r[i] ?? "").trim()) || headers.length <= 2);
  const h = headers.filter((_, i) => keep[i]);
  const lines = [`| ${h.map(cell).join(" | ")} |`, `| ${h.map(() => "---").join(" | ")} |`];
  for (const r of rows) lines.push(`| ${headers.map((_, i) => (keep[i] ? cell(r[i]) : null)).filter((v) => v !== null).join(" | ")} |`);
  return lines.join("\n");
}
const src = (s?: string) => (s ? ` *(${escapeMd(s)})*` : "");
export function uniqueSources(items: { source?: string }[]): string {
  return [...new Set(items.map((i) => (i.source ?? "").trim()).filter(Boolean))].join("; ");
}
export function slugify(s: string): string {
  const base = s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[ʻʼ‘’'`´]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48).replace(/-+$/, "");
  return base || "bolim";
}

/* ---------- item renderers ---------- */
function renderConcept(i: ArchiveItem): string {
  const parts: string[] = [];
  if (i.definition) parts.push(`**Taʼrif:** ${escapeMd(i.definition)}`);
  if (i.syntax) parts.push(`**Sintaksis:**\n\n${fence(i.syntax, "python")}`);
  if (i.explanation) parts.push(`**Izoh:** ${escapeMd(i.explanation)}`);
  if (i.code) parts.push(`**Kod misoli:**\n\n${fence(i.code, "python")}`);
  if (i.output) parts.push(`**Natija (output):**\n\n${fence(i.output, "text")}`);
  // `examples` repeats code/output in this archive; any example that differs is kept.
  for (const [n, e] of (i.examples ?? []).entries()) {
    if (e.code === i.code && e.output === i.output) continue;
    parts.push(`**Qoʻshimcha misol ${n + 1}:**\n\n${fence(e.code, "python")}${e.output ? `\n\n${fence(e.output, "text")}` : ""}`);
  }
  if (i.common_mistakes?.length) parts.push(`**Keng uchraydigan xatolar:**\n\n${i.common_mistakes.map((m) => `- ${escapeMd(m)}`).join("\n")}`);
  if (i.notes?.length) parts.push(`**Eslatmalar:**\n\n${i.notes.map((m) => `- ${escapeMd(m)}`).join("\n")}`);
  return parts.join("\n\n");
}
function renderTable(i: ArchiveItem): string { return mdTable(i.headers ?? [], i.rows ?? []); }

/** note/date items of one importance level, in source order: runs of notes -> bullets, runs of dates -> one table. */
function renderFacts(items: ArchiveItem[]): string {
  const out: string[] = []; let i = 0;
  while (i < items.length) {
    const kind = items[i].type; const run: ArchiveItem[] = [];
    while (i < items.length && items[i].type === kind) run.push(items[i++]);
    if (kind === "date") {
      out.push(mdTable(["Sana", "Voqea", "Ahamiyati", "Shaxslar", "Manba"], run.map((d) => [d.date ?? "", d.content ?? "", d.significance ?? "", (d.figures ?? []).join(", "), d.source ?? ""])));
    } else out.push(run.map((n) => `- ${escapeMd(n.content ?? "")}${src(n.source)}`).join("\n"));
  }
  return out.join("\n\n");
}

/* ---------- plan ---------- */
export function buildPlan(archive: Archive, review: Record<string, FlagReview>, errors: string[]): Plan {
  const plan: Plan = { subjects: [], topics: [], subtopics: [], notes: [], flags: [] };
  const flagItems = archive.subjects.flatMap((s) => s.topics.flatMap((t) => t.subtopics.flatMap((st) => st.items.filter((i) => i.type === "flag"))));
  const listNoOf = new Map(flagItems.map((f, idx) => [f.id, idx + 1]));
  archive.verification_list.forEach((v, idx) => {
    const f = flagItems[idx];
    if (!f || f.content?.trim() !== v.issue.trim()) errors.push(`verification_list[${idx + 1}] does not match flag item ${f?.id ?? "(none)"}`);
  });

  for (const s of archive.subjects) {
    const m = SUBJECT_MAP[s.subject_id];
    if (!m) { errors.push(`Unknown archive subject "${s.subject_id}" (no mapping in SUBJECT_MAP)`); continue; }
    plan.subjects.push(m);
    s.topics.forEach((t, ti) => {
      plan.topics.push({ id: t.topic_id, subjectId: m.id, title: t.topic, source: t.source ?? null, order: ti + 1 });
      const used = new Set<string>();
      t.subtopics.forEach((st, si) => {
        let sid = `${t.topic_id}-${slugify(st.subtopic)}`; if (used.has(sid)) errors.push(`Duplicate subtopic id ${sid}`); used.add(sid);
        plan.subtopics.push({ id: sid, topicId: t.topic_id, title: st.subtopic, order: si + 1 });
        const drafts: { rank: number; first: number; note: Omit<PlanNote, "order"> }[] = [];
        const facts = new Map<Importance, { first: number; items: ArchiveItem[] }>();
        st.items.forEach((it, idx) => {
          if (it.type === "flag") return;
          const imp = LEVEL_TO_IMPORTANCE[it.level];
          if (!imp) { errors.push(`${it.id}: unsupported level "${it.level}"`); return; }
          const base = { subjectId: m.id, topicId: t.topic_id, subtopicId: sid, importance: imp };
          if (it.type === "note" || it.type === "date") {
            const g = facts.get(imp) ?? { first: idx, items: [] }; g.items.push(it); facts.set(imp, g);
          } else {
            const title = (it.type === "concept" ? it.name : it.title)?.trim() || "";
            const content = it.type === "concept" ? renderConcept(it) : renderTable(it);
            drafts.push({ rank: RANK[imp], first: idx, note: { ...base, id: it.id, title, content, source: it.source ?? "", searchText: makeSearchText(title, content), itemIds: [it.id] } });
          }
        });
        for (const [imp, g] of facts) {
          const content = renderFacts(g.items);
          drafts.push({ rank: RANK[imp], first: g.first, note: { subjectId: m.id, topicId: t.topic_id, subtopicId: sid, importance: imp, id: `${sid}~${KEY[imp]}`, title: st.subtopic, content, source: uniqueSources(g.items), searchText: makeSearchText(st.subtopic, content), itemIds: g.items.map((x) => x.id) } });
        }
        drafts.sort((a, b) => a.rank - b.rank || a.first - b.first);
        drafts.forEach((d, n) => plan.notes.push({ ...d.note, order: n + 1 }));
        st.items.filter((i) => i.type === "flag").forEach((f, n) => {
          const no = listNoOf.get(f.id)!; const r = review[String(no)];
          if (!r) { errors.push(`Flag ${f.id} (list no. ${no}) has no entry in flag-review.json`); return; }
          plan.flags.push({ id: f.id, subtopicId: sid, listNo: no, status: r.status, text: (f.content ?? "").trim(), resolution: r.resolution ?? null, source: f.source ?? null, order: n + 1 });
        });
      });
    });
  }
  return plan;
}

/** Structural validation of a plan. Returns error messages (empty = valid). */
export function validatePlan(plan: Plan): string[] {
  const e: string[] = [];
  const uniq = (label: string, ids: string[]) => { const seen = new Set<string>(); for (const id of ids) { if (seen.has(id)) e.push(`duplicate ${label} id ${id}`); seen.add(id); } };
  uniq("topic", plan.topics.map((x) => x.id)); uniq("subtopic", plan.subtopics.map((x) => x.id)); uniq("note", plan.notes.map((x) => x.id)); uniq("flag", plan.flags.map((x) => x.id));
  const topics = new Set(plan.topics.map((x) => x.id)), subs = new Map(plan.subtopics.map((x) => [x.id, x]));
  for (const s of plan.subtopics) if (!topics.has(s.topicId)) e.push(`subtopic ${s.id}: unknown topic`);
  for (const n of plan.notes) {
    const st = subs.get(n.subtopicId);
    if (!st || st.topicId !== n.topicId) e.push(`note ${n.id}: subtopic/topic mismatch`);
    if (!n.title.trim()) e.push(`note ${n.id}: empty title`);
    if (!n.content.trim()) e.push(`note ${n.id}: empty content`);
    if (!n.source.trim()) e.push(`note ${n.id}: missing source reference`);
  }
  for (const f of plan.flags) { if (!subs.has(f.subtopicId)) e.push(`flag ${f.id}: unknown subtopic`); if (!f.text) e.push(`flag ${f.id}: empty text`); }
  return e;
}
