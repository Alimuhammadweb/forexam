"use client";
import { useMemo, useRef, useState } from "react";
import { ArrowLeft, Bold, Code2, Eye, Heading2, List, ListOrdered, Pencil, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorNote } from "@/components/ui/states";
import { NoteMarkdown } from "@/components/notes/note-markdown";
import { ApiFailure, api, CONTENT_MAX, TITLE_MAX } from "@/lib/notes-client";
import { parseNoteInput } from "@/lib/note-validation";
import { IMPORTANCE_LABEL, IMPORTANCE_ORDER } from "@/lib/note-text";
import type { Note, NoteImportanceKey, NotesTree } from "@/lib/note-types";

export function NoteEditor({ note, tree, defaults, onCancel, onSaved }: { note: Note | null; tree: NotesTree; defaults: { subjectId: string; topicId: string }; onCancel: () => void; onSaved: (n: Note) => void }) {
  const [title, setTitle] = useState(note?.title ?? "");
  const [content, setContent] = useState(note?.content ?? "");
  const [subjectId, setSubjectId] = useState(note?.subjectId ?? defaults.subjectId);
  const [topicId, setTopicId] = useState(note?.topicId ?? defaults.topicId);
  const [importance, setImportance] = useState<NoteImportanceKey | "">(note?.importance ?? "");
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const topics = useMemo(() => tree.subjects.find((s) => s.id === subjectId)?.topics ?? [], [tree, subjectId]);
  const dirty = title !== (note?.title ?? "") || content !== (note?.content ?? "") || subjectId !== (note?.subjectId ?? defaults.subjectId) || topicId !== (note?.topicId ?? defaults.topicId) || importance !== (note?.importance ?? "");

  const save = async () => {
    const body = { title, content, subjectId: subjectId || null, topicId: topicId || null, importance: importance || null };
    const check = parseNoteInput(body); if (!check.ok) { setError(check.error); return; }
    setBusy(true); setError(null);
    try {
      const res = note ? await api<{ note: Note }>(`/api/notes/${encodeURIComponent(note.id)}`, { method: "PATCH", body: JSON.stringify(body) }) : await api<{ note: Note }>("/api/notes", { method: "POST", body: JSON.stringify(body) });
      onSaved(res.note);
    } catch (e) { setError(e instanceof ApiFailure ? e.message : "Qaydni saqlab bo‘lmadi."); setBusy(false); }
  };
  const back = () => (dirty ? setConfirmLeave(true) : onCancel());

  const edit = (fn: (v: string, s: number, e: number) => { value: string; start: number; end: number }) => {
    const el = area.current; if (!el) return;
    const r = fn(content, el.selectionStart, el.selectionEnd); setContent(r.value);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(r.start, r.end); });
  };
  const wrap = (m: string) => edit((v, s, e) => ({ value: v.slice(0, s) + m + v.slice(s, e) + m + v.slice(e), start: s + m.length, end: e + m.length }));
  const prefix = (p: string) => edit((v, s, e) => { const ls = v.lastIndexOf("\n", s - 1) + 1; const block = v.slice(ls, e).split("\n").map((l, i) => (p === "1. " ? `${i + 1}. ` : p) + l).join("\n"); return { value: v.slice(0, ls) + block + v.slice(e), start: ls, end: ls + block.length }; });
  const codeBlock = () => edit((v, s, e) => { const sel = v.slice(s, e) || "print(\"salom\")"; const ins = `\n\`\`\`python\n${sel}\n\`\`\`\n`; return { value: v.slice(0, s) + ins + v.slice(e), start: s + 11, end: s + 11 + sel.length }; });
  const tools = [{ label: "Qalin matn", icon: Bold, run: () => wrap("**") }, { label: "Sarlavha", icon: Heading2, run: () => prefix("## ") }, { label: "Ro‘yxat", icon: List, run: () => prefix("- ") }, { label: "Raqamli ro‘yxat", icon: ListOrdered, run: () => prefix("1. ") }, { label: "Python kod bloki", icon: Code2, run: codeBlock }];

  return (
    <div className="animate-fade-up mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={back} aria-label="Orqaga"><ArrowLeft className="h-5 w-5" /></Button>
        <h2 className="text-xl font-bold tracking-tight">{note ? "Qaydni tahrirlash" : "Yangi qayd"}</h2>
      </div>
      <Card className="space-y-4 p-4 sm:p-6">
        <div>
          <label htmlFor="note-title" className="mb-1.5 block text-sm font-medium">Sarlavha</label>
          <input id="note-title" className="field" value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder="Masalan: Python sikllari bo‘yicha xulosa" />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="note-subject" className="mb-1.5 block text-sm font-medium">Fan <span className="font-normal text-muted-foreground">(ixtiyoriy)</span></label>
            <select id="note-subject" className="field" value={subjectId} onChange={(e) => { setSubjectId(e.target.value); setTopicId(""); }}>
              <option value="">Fan tanlanmagan</option>{tree.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="note-topic" className="mb-1.5 block text-sm font-medium">Mavzu <span className="font-normal text-muted-foreground">(ixtiyoriy)</span></label>
            <select id="note-topic" className="field" value={topicId} disabled={!subjectId} onChange={(e) => setTopicId(e.target.value)}>
              <option value="">Mavzu tanlanmagan</option>{topics.map((t) => <option key={t.id} value={t.id}>{t.title.slice(0, 80)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="note-importance" className="mb-1.5 block text-sm font-medium">Muhimlik <span className="font-normal text-muted-foreground">(ixtiyoriy)</span></label>
            <select id="note-importance" className="field" value={importance} onChange={(e) => setImportance(e.target.value as NoteImportanceKey | "")}>
              <option value="">Belgilanmagan</option>{IMPORTANCE_ORDER.map((l) => <option key={l} value={l}>{IMPORTANCE_LABEL[l]}</option>)}
            </select>
          </div>
        </div>
        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="note-content" className="text-sm font-medium">Matn <span className="font-normal text-muted-foreground">(Markdown)</span></label>
            <div className="flex gap-1" role="toolbar" aria-label="Formatlash">
              {tools.map(({ label, icon: Icon, run }) => <button key={label} type="button" disabled={preview} onClick={run} title={label} aria-label={label} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-border bg-field text-muted-foreground transition-colors hover:border-[#34416a] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"><Icon className="h-4 w-4" /></button>)}
              <button type="button" onClick={() => setPreview((p) => !p)} title={preview ? "Tahrirlash" : "Ko‘rinish"} aria-label={preview ? "Tahrirlashga qaytish" : "Ko‘rinishni ochish"} aria-pressed={preview} className="ml-1 flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-field px-2.5 text-xs text-muted-foreground transition-colors hover:border-[#34416a] hover:text-foreground">{preview ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}{preview ? "Tahrir" : "Ko‘rinish"}</button>
            </div>
          </div>
          {preview ? <div className="field min-h-[16rem] overflow-auto sm:min-h-[22rem]">{content.trim() ? <NoteMarkdown content={content} /> : <p className="text-sm text-muted-foreground">Ko‘rsatish uchun matn yo‘q.</p>}</div>
            : <textarea id="note-content" ref={area} className="field min-h-[16rem] resize-y font-mono text-sm leading-relaxed sm:min-h-[22rem]" value={content} maxLength={CONTENT_MAX} onChange={(e) => setContent(e.target.value)} placeholder={"Qaydingizni shu yerga yozing…\n\n## Sarlavha\n- ro‘yxat bandi\n**qalin matn**\n\n```python\nprint(\"salom\")\n```"} />}
          <p className="mt-1.5 text-right text-xs text-muted-foreground">{content.length} / {CONTENT_MAX}</p>
        </div>
        {error && <ErrorNote message={error} />}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={back} disabled={busy}>Bekor qilish</Button>
          <Button onClick={save} disabled={busy}><Save className="h-4 w-4" />{busy ? "Saqlanmoqda…" : "Saqlash"}</Button>
        </div>
      </Card>
      <ConfirmDialog open={confirmLeave} title="Saqlanmagan o‘zgarishlar bor" confirmLabel="Saqlamasdan chiqish" cancelLabel="Tahrirlashni davom ettirish" tone="danger" onConfirm={onCancel} onCancel={() => setConfirmLeave(false)}>Qaydga kiritilgan o‘zgarishlar saqlanmagan. Chiqsangiz, ular yo‘qoladi.</ConfirmDialog>
    </div>
  );
}
