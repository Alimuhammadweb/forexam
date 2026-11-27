"use client";
import { useMemo, useRef, useState } from "react";
import { ArrowDownUp, ArrowLeft, Bold, Heading2, List, ListOrdered, NotebookPen, Pencil, Plus, Save, Search, StickyNote, Trash2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState, ErrorNote, Spinner } from "@/components/ui/states";
import { NoteContent, excerpt } from "@/components/notes/note-content";
import { CONTENT_MAX, TITLE_MAX, createNote, deleteNote, searchNotes, sortNotes, updateNote, useNotes, type Note, type NoteSort } from "@/lib/notes";
import { useHydrated } from "@/lib/storage";
import { themeFor } from "@/lib/theme";
import { cn, formatDateTime } from "@/lib/utils";
import type { SubjectInfo } from "@/lib/types";

type Mode = { type: "list" } | { type: "view"; id: string } | { type: "edit"; id: string | null };

function SubjectChip({ subject }: { subject: SubjectInfo | undefined }) {
  if (!subject) return null;
  const t = themeFor(subject.color);
  return <span className={cn("max-w-full truncate rounded-full px-2.5 py-0.5 text-xs font-medium", t.iconWrap, t.text)}>{subject.name}</span>;
}

function Dates({ note }: { note: Note }) {
  const edited = note.updatedAt !== note.createdAt;
  return (
    <p className="text-xs text-muted-foreground">
      Yaratilgan: {formatDateTime(note.createdAt)}{edited && <> · O‘zgartirilgan: {formatDateTime(note.updatedAt)}</>}
    </p>
  );
}

function Editor({ note, subjects, onCancel, onSaved }: { note: Note | null; subjects: SubjectInfo[]; onCancel: () => void; onSaved: (n: Note) => void }) {
  const [title, setTitle] = useState(note?.title ?? "");
  const [content, setContent] = useState(note?.content ?? "");
  const [subjectId, setSubjectId] = useState<string>(note?.subjectId && subjects.some((s) => s.id === note.subjectId) ? note.subjectId : "");
  const [error, setError] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const dirty = title !== (note?.title ?? "") || content !== (note?.content ?? "") || subjectId !== (note?.subjectId ?? "");

  const save = () => {
    const input = { title, content, subjectId: subjectId || null };
    const res = note ? updateNote(note.id, input) : createNote(input);
    if (res.ok) onSaved(res.note); else setError(res.error);
  };
  const back = () => (dirty ? setConfirmLeave(true) : onCancel());

  const edit = (fn: (value: string, start: number, end: number) => { value: string; start: number; end: number }) => {
    const el = area.current; if (!el) return;
    const r = fn(content, el.selectionStart, el.selectionEnd);
    setContent(r.value);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(r.start, r.end); });
  };
  const wrap = (mark: string) => edit((v, s, e) => ({ value: v.slice(0, s) + mark + v.slice(s, e) + mark + v.slice(e), start: s + mark.length, end: e + mark.length }));
  const prefix = (p: string) => edit((v, s, e) => {
    const ls = v.lastIndexOf("\n", s - 1) + 1;
    const block = v.slice(ls, e).split("\n").map((l, i) => (p === "1. " ? `${i + 1}. ` : p) + l).join("\n");
    return { value: v.slice(0, ls) + block + v.slice(e), start: ls, end: ls + block.length };
  });

  const tools = [
    { label: "Qalin matn", icon: Bold, run: () => wrap("**") },
    { label: "Sarlavha", icon: Heading2, run: () => prefix("## ") },
    { label: "Ro‘yxat", icon: List, run: () => prefix("- ") },
    { label: "Raqamli ro‘yxat", icon: ListOrdered, run: () => prefix("1. ") },
  ];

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
        <div>
          <label htmlFor="note-subject" className="mb-1.5 block text-sm font-medium">Fan <span className="font-normal text-muted-foreground">(ixtiyoriy)</span></label>
          <select id="note-subject" className="field" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">Fan tanlanmagan</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="note-content" className="text-sm font-medium">Matn</label>
            <div className="flex gap-1" role="toolbar" aria-label="Formatlash">
              {tools.map(({ label, icon: Icon, run }) => (
                <button key={label} type="button" onClick={run} title={label} aria-label={label}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-border bg-field text-muted-foreground transition-colors hover:border-[#34416a] hover:text-foreground"><Icon className="h-4 w-4" /></button>
              ))}
            </div>
          </div>
          <textarea id="note-content" ref={area} className="field min-h-[16rem] resize-y leading-relaxed sm:min-h-[22rem]" value={content} maxLength={CONTENT_MAX} onChange={(e) => setContent(e.target.value)}
            placeholder={"Qaydingizni shu yerga yozing…\n\n## Sarlavha\n- ro‘yxat bandi\n**qalin matn**"} />
          <p className="mt-1.5 text-right text-xs text-muted-foreground">{content.length} / {CONTENT_MAX}</p>
        </div>
        {error && <ErrorNote message={error} />}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={back}>Bekor qilish</Button>
          <Button onClick={save}><Save className="h-4 w-4" />Saqlash</Button>
        </div>
      </Card>
      <ConfirmDialog open={confirmLeave} title="Saqlanmagan o‘zgarishlar bor" confirmLabel="Saqlamasdan chiqish" cancelLabel="Tahrirlashni davom ettirish" tone="danger" onConfirm={onCancel} onCancel={() => setConfirmLeave(false)}>
        Qaydga kiritilgan o‘zgarishlar saqlanmagan. Chiqsangiz, ular yo‘qoladi.
      </ConfirmDialog>
    </div>
  );
}

export function NotesView({ subjects }: { subjects: SubjectInfo[] }) {
  const ready = useHydrated();
  const { notes, recovered } = useNotes();
  const [mode, setMode] = useState<Mode>({ type: "list" });
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<NoteSort>("newest");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [toDelete, setToDelete] = useState<Note | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const subjectById = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const visible = useMemo(() => {
    const filtered = subjectFilter === "all" ? notes : subjectFilter === "none" ? notes.filter((n) => !n.subjectId) : notes.filter((n) => n.subjectId === subjectFilter);
    return sortNotes(searchNotes(filtered, query), sort);
  }, [notes, query, sort, subjectFilter]);

  if (!ready) return <Spinner label="Qaydlar yuklanmoqda…" />;

  const current = mode.type === "list" ? null : notes.find((n) => n.id === (mode.type === "view" ? mode.id : mode.id)) ?? null;

  if (mode.type === "edit") {
    if (mode.id && !current) return <EmptyState icon={StickyNote} title="Qayd topilmadi" action={<Button onClick={() => setMode({ type: "list" })}>Qaydlarga qaytish</Button>} />;
    return <Editor key={mode.id ?? "new"} note={current} subjects={subjects} onCancel={() => setMode(current ? { type: "view", id: current.id } : { type: "list" })} onSaved={(n) => setMode({ type: "view", id: n.id })} />;
  }

  const confirmDelete = (
    <ConfirmDialog open={!!toDelete} tone="danger" title="Qayd o‘chirilsinmi?" confirmLabel="O‘chirish"
      onCancel={() => { setToDelete(null); setDeleteError(null); }}
      onConfirm={() => { if (!toDelete) return; if (deleteNote(toDelete.id)) { setToDelete(null); setDeleteError(null); if (mode.type === "view") setMode({ type: "list" }); } else setDeleteError("Qaydni o‘chirib bo‘lmadi."); }}>
      “{toDelete?.title || "Sarlavhasiz qayd"}” qaydi butunlay o‘chiriladi. Bu amalni bekor qilib bo‘lmaydi.
      {deleteError && <span className="mt-2 block text-danger">{deleteError}</span>}
    </ConfirmDialog>
  );

  if (mode.type === "view") {
    if (!current) return <EmptyState icon={StickyNote} title="Qayd topilmadi" action={<Button onClick={() => setMode({ type: "list" })}>Qaydlarga qaytish</Button>} />;
    return (
      <div className="animate-fade-up mx-auto max-w-3xl space-y-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => setMode({ type: "list" })} aria-label="Qaydlarga qaytish"><ArrowLeft className="h-5 w-5" /></Button>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setMode({ type: "edit", id: current.id })}><Pencil className="h-4 w-4" />Tahrirlash</Button>
            <Button variant="secondary" size="sm" className="text-danger hover:border-danger/40" onClick={() => setToDelete(current)}><Trash2 className="h-4 w-4" />O‘chirish</Button>
          </div>
        </div>
        <Card className="space-y-4 p-5 sm:p-8">
          <div className="space-y-2">
            <SubjectChip subject={current.subjectId ? subjectById.get(current.subjectId) : undefined} />
            <h2 className="break-words text-2xl font-bold tracking-tight">{current.title || "Sarlavhasiz qayd"}</h2>
            <Dates note={current} />
          </div>
          <hr className="border-border" />
          {current.content.trim() ? <NoteContent content={current.content} /> : <p className="text-sm text-muted-foreground">Bu qaydda matn yo‘q.</p>}
        </Card>
        {confirmDelete}
      </div>
    );
  }

  return (
    <div className="animate-fade-up space-y-6">
      {recovered && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/8 px-4 py-3 text-sm text-muted-foreground">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <p>Saqlangan qaydlarning bir qismini o‘qib bo‘lmadi. Asl ma’lumotning zaxira nusxasi brauzerda saqlab qo‘yildi, o‘qiladigan qaydlar esa ko‘rsatilmoqda.</p>
        </div>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Qaydlarni qidirish" placeholder="Sarlavha va matn bo‘yicha qidirish…" className="field pl-10" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:flex">
          <div className="relative">
            <ArrowDownUp className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <select aria-label="Saralash" value={sort} onChange={(e) => setSort(e.target.value as NoteSort)} className="field pl-9 sm:w-44">
              <option value="newest">Avval yangilari</option><option value="oldest">Avval eskilari</option>
            </select>
          </div>
          <select aria-label="Fan bo‘yicha filtr" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)} className="field sm:w-56">
            <option value="all">Barcha fanlar</option><option value="none">Fansiz qaydlar</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <Button onClick={() => setMode({ type: "edit", id: null })}><Plus className="h-4 w-4" />Yangi qayd</Button>
      </div>

      {notes.length === 0 ? (
        <Card className="p-4 sm:p-8">
          <EmptyState icon={NotebookPen} title="Hozircha qaydlar yo‘q" text="Shaxsiy xulosalaringiz va o‘quv eslatmalaringizni shu yerda yozib boring. Qaydlar faqat shu brauzerda saqlanadi."
            action={<Button onClick={() => setMode({ type: "edit", id: null })}><Plus className="h-4 w-4" />Birinchi qaydni yozish</Button>} />
        </Card>
      ) : visible.length === 0 ? (
        <Card className="p-4 sm:p-8"><EmptyState icon={Search} title="Hech narsa topilmadi" text="Qidiruv so‘zini yoki filtrni o‘zgartirib ko‘ring."
          action={<Button variant="secondary" onClick={() => { setQuery(""); setSubjectFilter("all"); }}>Filtrlarni tozalash</Button>} /></Card>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{visible.length === notes.length ? `Jami ${notes.length} ta qayd` : `${notes.length} tadan ${visible.length} tasi ko‘rsatilmoqda`}</p>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((n) => (
              <li key={n.id} className="min-w-0">
                <Card className="group flex h-full flex-col p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#34416a]">
                  <button onClick={() => setMode({ type: "view", id: n.id })} className="min-w-0 flex-1 cursor-pointer rounded-lg text-left">
                    <SubjectChip subject={n.subjectId ? subjectById.get(n.subjectId) : undefined} />
                    <h3 className="mt-2 line-clamp-2 break-words text-base font-semibold leading-snug">{n.title || "Sarlavhasiz qayd"}</h3>
                    <p className="mt-1.5 line-clamp-4 break-words text-sm leading-relaxed text-muted-foreground">{excerpt(n.content) || "Matn yo‘q"}</p>
                  </button>
                  <div className="mt-4 flex items-end justify-between gap-2 border-t border-border pt-3">
                    <Dates note={n} />
                    <div className="flex shrink-0 gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setMode({ type: "edit", id: n.id })} aria-label={`Tahrirlash: ${n.title}`}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 hover:text-danger" onClick={() => setToDelete(n)} aria-label={`O‘chirish: ${n.title}`}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
      {confirmDelete}
    </div>
  );
}
