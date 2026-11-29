// Pure tests (no database): npm run test:notes
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildPlan, escapeMd, fence, slugify, validatePlan, type Archive, type FlagReview } from "../../prisma/notes-import/build";
import { excerpt, makeSearchText, normalizeText, searchTokens } from "../../src/lib/note-text";
import { parseLocalNotes, parseNoteInput } from "../../src/lib/note-validation";

const archive: Archive = JSON.parse(readFileSync("prisma/notes-data/UniPrep_Study_Notes.json", "utf8"));
const review: Record<string, FlagReview> = JSON.parse(readFileSync("prisma/notes-data/flag-review.json", "utf8")).flags;
const errors: string[] = [];
const plan = buildPlan(archive, review, errors); errors.push(...validatePlan(plan));
const allItems = archive.subjects.flatMap((s) => s.topics.flatMap((t) => t.subtopics.flatMap((st) => st.items)));

test("archive builds a valid plan with the expected hierarchy", () => {
  assert.deepEqual(errors, []);
  assert.equal(plan.subjects.length, 4); assert.equal(plan.topics.length, 42); assert.equal(plan.subtopics.length, 167);
  assert.equal(plan.notes.length, 442); assert.equal(plan.flags.length, 130);
  assert.deepEqual(plan.subjects.map((s) => s.name), ["O‘zbekistonning eng yangi tarixi", "Biznesda muloqot ko‘nikmalari", "Sun’iy intellekt asoslari", "Dasturlashga kirish (Python)"]);
  for (const id of ["notes", "topics", "subtopics", "flags"] as const) { const ids = plan[id].map((x) => x.id); assert.equal(new Set(ids).size, ids.length, `${id} ids unique`); }
});

test("every non-flag source item is in exactly one note; flags never become notes", () => {
  const count = new Map<string, number>();
  for (const n of plan.notes) for (const id of n.itemIds) count.set(id, (count.get(id) ?? 0) + 1);
  const content = allItems.filter((i) => i.type !== "flag");
  assert.equal(content.length, 771);
  for (const i of content) assert.equal(count.get(i.id), 1, `${i.id} covered once`);
  for (const i of allItems.filter((x) => x.type === "flag")) assert.equal(count.has(i.id), false);
  assert.equal(plan.notes.some((n) => n.title.toLowerCase().includes("tekshirish ro")), false);
});

test("importance labels are preserved from the archive", () => {
  const byId = new Map(plan.notes.map((n) => [n.id, n]));
  const map = { "MUST MEMORIZE": "MUST_MEMORIZE", IMPORTANT: "IMPORTANT", UNDERSTAND: "UNDERSTAND" } as const;
  for (const i of allItems.filter((x) => x.type === "concept" || x.type === "table")) assert.equal(byId.get(i.id)?.importance, map[i.level as keyof typeof map]);
  for (const n of plan.notes) assert.ok(["MUST_MEMORIZE", "IMPORTANT", "UNDERSTAND"].includes(n.importance));
});

test("Python code, indentation and output are preserved verbatim in fenced blocks", () => {
  const byId = new Map(plan.notes.map((n) => [n.id, n]));
  const concepts = allItems.filter((i) => i.type === "concept");
  assert.equal(concepts.length, 131);
  let indented = 0;
  for (const c of concepts) {
    const md = byId.get(c.id)!.content;
    assert.ok(md.includes(fence(c.code!, "python")), `${c.id}: code block verbatim`);
    if (c.output) assert.ok(md.includes(fence(c.output, "text")), `${c.id}: output block verbatim`);
    if (/\n {2,}\S/.test(c.code!)) indented++;
  }
  assert.ok(indented >= 40, `snippets with indentation: ${indented}`);
});

test("fenced blocks cannot be broken by their own content", () => {
  const f = fence("a\n```\nb", "python"); assert.ok(f.startsWith("````python")); assert.ok(f.endsWith("````"));
});

test("verification flags: all 130 classified, statuses valid, corrections come from execution", () => {
  assert.equal(Object.keys(review).length, 130);
  const c = { UNRESOLVED: 0, MISSING: 0, CORRECTED: 0, INFO: 0 } as Record<string, number>;
  for (const f of plan.flags) { assert.ok(f.status in c); c[f.status]++; assert.ok(f.listNo >= 1 && f.listNo <= 130); }
  assert.deepEqual(c, { UNRESOLVED: 31, MISSING: 42, CORRECTED: 11, INFO: 46 });
  for (const [k, v] of Object.entries(review)) if (v.status === "CORRECTED") assert.equal(v.verifiedBy, "execution", `#${k}`);
  assert.deepEqual(plan.flags.map((f) => f.listNo).sort((a, b) => a - b), Array.from({ length: 130 }, (_, i) => i + 1));
});

test("every note has a source reference and non-empty title/content", () => {
  for (const n of plan.notes) { assert.ok(n.source.trim(), n.id); assert.ok(n.title.trim(), n.id); assert.ok(n.content.trim(), n.id); }
});

test("plain source text is escaped, tables stay valid", () => {
  assert.equal(escapeMd("*args va **kwargs, C#, a_b"), "\\*args va \\*\\*kwargs, C#, a\\_b");
  assert.equal(escapeMd("# sarlavha"), "\\# sarlavha");
  const t = plan.notes.find((n) => n.id === "tarix-01-t-001")!; const rows = t.content.split("\n");
  assert.ok(rows.every((r) => r.startsWith("|") && r.endsWith("|"))); assert.match(rows[1], /^\| (--- \| )*--- \|$/);
});

test("search normalisation unifies Uzbek apostrophes and case", () => {
  for (const v of ["Oʻzbekiston", "O‘zbekiston", "O’zbekiston", "O'zbekiston", "o`zbekiston"]) assert.equal(normalizeText(v), "o'zbekiston");
  assert.ok(makeSearchText("Sikl", "for  i in range").includes("for i in range"));
  assert.deepEqual(searchTokens("  Mustaqillik   YILI "), ["mustaqillik", "yili"]);
  const n = plan.notes.find((x) => x.searchText.includes("mustaqillik"))!; assert.ok(n);
  assert.ok(plan.notes.some((x) => x.searchText.includes(normalizeText("Oʻzbekiston"))));
});

test("excerpt strips markdown and code", () => {
  const e = excerpt("**Taʼrif:** matn\n\n```python\nprint(1)\n```\n\n- band");
  assert.ok(!e.includes("print") && !e.includes("**") && e.includes("matn"));
});

test("note input validation", () => {
  assert.equal(parseNoteInput({ title: "", content: "  " }).ok, false);
  assert.equal(parseNoteInput({ title: "x".repeat(161), content: "a" }).ok, false);
  assert.equal(parseNoteInput({ title: "a", content: "b", importance: "BAD" }).ok, false);
  assert.equal(parseNoteInput(null).ok, false);
  const ok = parseNoteInput({ title: " T ", content: "c", subjectId: "s-history", importance: "IMPORTANT" });
  assert.ok(ok.ok && ok.value.title === "T" && ok.value.importance === "IMPORTANT" && ok.value.topicId === null);
});

test("legacy browser notes are validated, bad entries skipped", () => {
  const now = new Date().toISOString();
  const r = parseLocalNotes({ notes: [{ id: "a", title: "T", content: "c", subjectId: null, createdAt: now, updatedAt: now }, { id: "a", title: "dup", content: "c", createdAt: now, updatedAt: now }, { id: "b" }, "x"] })!;
  assert.equal(r.notes.length, 1); assert.equal(r.skipped, 3);
  assert.equal(parseLocalNotes({ notes: "no" }), null);
});

test("slugify is stable and url-safe", () => {
  assert.equal(slugify("Eng yangi tarixning bosqichlari"), "eng-yangi-tarixning-bosqichlari");
  assert.match(slugify("Oʻzbekiston: 1991–2016!"), /^[a-z0-9-]+$/);
});
