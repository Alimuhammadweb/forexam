"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowDownUp, ArrowLeft, BookOpen, ChevronDown, CircleHelp, DatabaseBackup, FolderOpen, NotebookPen, Pencil, Plus, Search, StickyNote, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState, ErrorNote, Spinner } from "@/components/ui/states";
import { FlagPanel, IMPORTANCE_STYLE, ImportanceBadge, PersonalBadge } from "@/components/notes/note-badges";
import { NoteEditor } from "@/components/notes/note-editor";
import { NoteMarkdown } from "@/components/notes/note-markdown";
import { TopicReader } from "@/components/notes/topic-reader";
import { ApiFailure, api, markLegacyMigrated, readLegacyNotes, useFetch } from "@/lib/notes-client";
import { IMPORTANCE_LABEL, IMPORTANCE_ORDER } from "@/lib/note-text";
import type { FlagInfo, Note, NoteImportanceKey, NoteSort, NoteSummary, NotesTree } from "@/lib/note-types";
import { themeFor } from "@/lib/theme";
import { cn, formatDateTime } from "@/lib/utils";

const PAGE = 60;
const SORTS: { v: NoteSort; label: string }[] = [{ v: "order", label: "Dars tartibi bo‘yicha" }, { v: "newest", label: "Avval yangilari" }, { v: "oldest", label: "Avval eskilari" }, { v: "title", label: "Sarlavha bo‘yicha" }];

/** All navigation state lives in the URL, so the back button and shared links work. */
function useParams() {
  const sp = useSearchParams(), router = useRouter(), pathname = usePathname();
  const get = (k: string) => sp.get(k) ?? "";
  const set = useCallback((patch: Record<string, string | null>, push = true) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    const qs = next.toString(); const url = qs ? `${pathname}?${qs}` : pathname;
    if (push) router.push(url, { scroll: false }); else router.replace(url, { scroll: false });
  }, [sp, router, pathname]);
  return { get, set };
}

function Breadcrumb({ tree, note }: { tree: NotesTree; note: { subjectId: string | null; topicTitle: string | null; subtopicTitle: string | null } }) {
  const subject = tree.subjects.find((s) => s.id === note.subjectId);
  const parts = [subject?.name, note.topicTitle?.split(".")[0], note.subtopicTitle].filter(Boolean);
  return parts.length ? <p className="truncate text-xs text-muted-foreground">{parts.join(" › ")}</p> : null;
}

/* ───────── legacy browser notes → database ───────── */
function LegacyBanner({ onDone }: { onDone: () => void }) {
  const [count, setCount] = useState(0); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setCount(readLegacyNotes().length); }, []);
  if (count === 0 && !msg) return null;
  const move = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await api<{ imported: number; alreadyThere: number; skipped: number }>("/api/notes/import-local", { method: "POST", body: JSON.stringify({ notes: readLegacyNotes() }) });
      markLegacyMigrated(); setCount(0); setMsg(`${r.imported + r.alreadyThere} ta qayd bazaga ko‘chirildi${r.skipped ? ` (${r.skipped} tasi o‘qib bo‘lmadi)` : ""}. Brauzerdagi nusxa o‘chirilmadi.`); onDone();
    } catch (e) { setErr(e instanceof ApiFailure ? e.message : "Ko‘chirib bo‘lmadi."); } finally { setBusy(false); }
  };
  return (
    <div role="status" className="flex flex-col gap-3 rounded-xl border border-brand/30 bg-brand/8 px-4 py-3 text-sm sm:flex-row sm:items-center">
      <DatabaseBackup className="h-5 w-5 shrink-0 text-brand" />
      <p className="flex-1 text-muted-foreground">{msg ?? <>Bu brauzerda <b className="text-foreground">{count} ta</b> eski shaxsiy qayd saqlangan. Endi qaydlar bazada saqlanadi — eski qaydlaringizni ko‘chirib oling.</>}{err && <span className="mt-1 block text-danger">{err}</span>}</p>
      {count > 0 && <Button size="sm" onClick={move} disabled={busy}>{busy ? "Ko‘chirilmoqda…" : "Bazaga ko‘chirish"}</Button>}
    </div>
  );
}

/* ───────── navigation tree ───────── */
function NavTree({ tree, s, t, origin, onPick }: { tree: NotesTree; s: string; t: string; origin: string; onPick: (p: Record<string, string | null>) => void }) {
  const base: Record<string, string | null> = { n: null, edit: null, v: null, q: null };
  const item = "flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors";
  return (
    <nav aria-label="Fanlar va mavzular" className="space-y-1">
      <button onClick={() => onPick({ ...base, s: null, t: null, o: null })} aria-current={!s && !t && !origin ? "true" : undefined} className={cn(item, !s && !t && !origin ? "bg-primary/15 text-foreground" : "text-muted-foreground hover:bg-white/5 hover:text-foreground")}>
        <BookOpen className="h-4 w-4" />Barcha qaydlar<span className="ml-auto text-xs">{tree.totalImported + tree.totalPersonal}</span>
      </button>
      {tree.subjects.map((sub) => {
        const open = s === sub.id; const th = themeFor(sub.color);
        return (
          <div key={sub.id}>
            <button onClick={() => onPick({ ...base, s: sub.id, t: null, o: null })} aria-expanded={open} className={cn(item, open && !t ? "bg-primary/15 text-foreground" : "text-muted-foreground hover:bg-white/5 hover:text-foreground")}>
              <span className={cn("h-2 w-2 shrink-0 rounded-full", th.bar)} /><span className="min-w-0 flex-1 truncate font-medium">{sub.name}</span>
              <span className="text-xs">{sub.noteCount + sub.personalCount}</span><ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
            </button>
            {open && (
              <ul className="ml-3 mt-1 space-y-0.5 border-l border-border pl-2">
                {sub.topics.map((tp) => (
                  <li key={tp.id}>
                    <button onClick={() => onPick({ ...base, s: sub.id, t: tp.id, o: null })} aria-current={t === tp.id ? "true" : undefined} title={tp.title}
                      className={cn("flex w-full cursor-pointer items-start gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] leading-snug transition-colors", t === tp.id ? "bg-primary/15 text-foreground" : "text-muted-foreground hover:bg-white/5 hover:text-foreground")}>
                      <span className="line-clamp-2 flex-1">{tp.title}</span>
                      <span className="mt-0.5 shrink-0 text-[11px]">{tp.noteCount + tp.personalCount}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
      <button onClick={() => onPick({ ...base, s: null, t: null, o: "USER" })} aria-current={origin === "USER" ? "true" : undefined} className={cn(item, "mt-2 border-t border-border pt-3", origin === "USER" ? "bg-violet-400/15 text-foreground" : "text-muted-foreground hover:bg-white/5 hover:text-foreground")}>
        <StickyNote className="h-4 w-4 text-violet-300" />Shaxsiy qaydlarim<span className="ml-auto text-xs">{tree.totalPersonal}</span>
      </button>
    </nav>
  );
}

/* ───────── single note ───────── */
function NoteDetail({ id, tree, onBack, onEdit, onDeleted }: { id: string; tree: NotesTree; onBack: () => void; onEdit: (n: Note) => void; onDeleted: () => void }) {
  const r = useFetch<{ note: Note; flags: FlagInfo[] }>(`/api/notes/${encodeURIComponent(id)}`);
  const [del, setDel] = useState(false); const [delErr, setDelErr] = useState<string | null>(null);
  if (r.loading) return <Spinner label="Qayd yuklanmoqda…" />;
  if (r.error || !r.data) return <EmptyState icon={StickyNote} title="Qayd topilmadi" text={r.error ?? undefined} action={<Button onClick={onBack}>Qaydlarga qaytish</Button>} />;
  const { note, flags } = r.data; const mine = note.origin === "USER";
  const edited = note.updatedAt !== note.createdAt;
  return (
    <div className="animate-fade-up mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={onBack} aria-label="Orqaga"><ArrowLeft className="h-5 w-5" /></Button>
        {mine && <div className="ml-auto flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => onEdit(note)}><Pencil className="h-4 w-4" />Tahrirlash</Button>
          <Button variant="secondary" size="sm" className="text-danger hover:border-danger/40" onClick={() => setDel(true)}><Trash2 className="h-4 w-4" />O‘chirish</Button>
        </div>}
      </div>
      <Card className={cn("space-y-4 border-l-4 p-5 sm:p-8", note.importance ? IMPORTANCE_STYLE[note.importance].bar : mine ? "border-l-violet-400" : "")}>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">{mine ? <PersonalBadge /> : null}<ImportanceBadge level={note.importance} /></div>
          <Breadcrumb tree={tree} note={note} />
          <h2 className="break-words text-2xl font-bold tracking-tight">{note.title || "Sarlavhasiz qayd"}</h2>
          {mine ? <p className="text-xs text-muted-foreground">Yaratilgan: {formatDateTime(note.createdAt)}{edited && <> · O‘zgartirilgan: {formatDateTime(note.updatedAt)}</>}</p>
            : <p className="text-xs text-muted-foreground">Tayyor o‘quv qaydi · tahrirlab bo‘lmaydi</p>}
        </div>
        <hr className="border-border" />
        {note.content.trim() ? <NoteMarkdown content={note.content} /> : <p className="text-sm text-muted-foreground">Bu qaydda matn yo‘q.</p>}
        {note.source && <p className="border-t border-border pt-3 text-xs text-muted-foreground">Manba: {note.source}</p>}
      </Card>
      <FlagPanel flags={flags} defaultOpen />
      <ConfirmDialog open={del} tone="danger" title="Qayd o‘chirilsinmi?" confirmLabel="O‘chirish" onCancel={() => { setDel(false); setDelErr(null); }}
        onConfirm={async () => { try { await api(`/api/notes/${encodeURIComponent(note.id)}`, { method: "DELETE" }); setDel(false); onDeleted(); } catch (e) { setDelErr(e instanceof ApiFailure ? e.message : "Qaydni o‘chirib bo‘lmadi."); } }}>
        “{note.title || "Sarlavhasiz qayd"}” qaydi butunlay o‘chiriladi. Bu amalni bekor qilib bo‘lmaydi.{delErr && <span className="mt-2 block text-danger">{delErr}</span>}
      </ConfirmDialog>
    </div>
  );
}

/* ───────── main ───────── */
export function NotesView() {
  const { get, set } = useParams();
  const s = get("s"), t = get("t"), n = get("n"), edit = get("edit"), view = get("v"), imp = get("imp") as NoteImportanceKey | "", origin = get("o"), sort = (get("sort") || "order") as NoteSort, q = get("q");
  const tree = useFetch<NotesTree>("/api/notes/tree");
  const [qInput, setQInput] = useState(q); const [limit, setLimit] = useState(PAGE); const [navOpen, setNavOpen] = useState(false);
  useEffect(() => setQInput(q), [q]);
  useEffect(() => { if (qInput === q) return; const h = setTimeout(() => { set({ q: qInput.trim() || null, n: null, edit: null, v: view || (t ? "list" : null) }, false); setLimit(PAGE); }, 300); return () => clearTimeout(h); }, [qInput, q, set, view, t]);

  const subject = tree.data?.subjects.find((x) => x.id === s);
  const topic = subject?.topics.find((x) => x.id === t);
  const filtering = !!q || !!imp || !!origin || view === "list";
  const mode: "edit" | "note" | "reader" | "overview" | "list" = edit ? "edit" : n ? "note" : t && !filtering ? "reader" : s && !t && !filtering ? "overview" : "list";
  const listUrl = mode === "list" ? `/api/notes?${new URLSearchParams({ ...(s ? { subjectId: s } : {}), ...(t ? { topicId: t } : {}), ...(imp ? { importance: imp } : {}), ...(origin ? { origin } : {}), ...(q ? { q } : {}), sort, limit: String(limit) })}` : null;
  const list = useFetch<{ notes: NoteSummary[]; total: number }>(listUrl);
  const editing = useFetch<{ note: Note }>(edit && edit !== "new" ? `/api/notes/${encodeURIComponent(edit)}` : null);

  const refreshAll = () => { tree.reload(); list.reload(); };
  const pick = (p: Record<string, string | null>, keepQuery = "") => { setNavOpen(false); setLimit(PAGE); setQInput(keepQuery); set({ imp: null, sort: null, ...p, q: keepQuery || null }); };

  if (tree.loading && !tree.data) return <Spinner label="Qaydlar yuklanmoqda…" />;
  if (tree.error || !tree.data) return <Card className="mx-auto mt-8 max-w-xl space-y-3 p-8 text-center"><ErrorNote message={tree.error ?? "Qaydlarni yuklab bo‘lmadi."} /><p className="text-sm text-muted-foreground">PostgreSQL ishlayotganini va migratsiyalar qo‘llanganini tekshiring.</p><Button variant="secondary" onClick={tree.reload}>Qayta urinish</Button></Card>;
  const data = tree.data;
  const openNote = (id: string) => set({ n: id, edit: null });
  const backToList = () => set({ n: null, edit: null });
  const scopeName = topic ? topic.title.split(".")[0] + (topic.title.includes(".") ? "." : "") : subject?.name;
  const searchEverywhere = () => pick({ s: null, t: null, o: null }, q);

  const body = (() => {
    if (mode === "edit") {
      if (edit !== "new" && editing.loading) return <Spinner label="Qayd yuklanmoqda…" />;
      if (edit !== "new" && (editing.error || !editing.data)) return <EmptyState icon={StickyNote} title="Qayd topilmadi" action={<Button onClick={backToList}>Qaydlarga qaytish</Button>} />;
      return <NoteEditor key={edit} note={editing.data?.note ?? null} tree={data} defaults={{ subjectId: s, topicId: t }} onCancel={() => (n ? set({ edit: null }) : backToList())} onSaved={(saved) => { tree.reload(); set({ n: saved.id, edit: null }); }} />;
    }
    if (mode === "note") return <NoteDetail key={n} id={n} tree={data} onBack={() => set({ n: null })} onEdit={(x) => set({ edit: x.id })} onDeleted={() => { tree.reload(); set({ n: null, edit: null }); }} />;
    if (mode === "reader" && topic) return <TopicReader key={`${t}-${imp}`} topicId={t} importance={imp || null} onOpenNote={openNote} />;
    if (mode === "overview" && subject) {
      return (
        <div className="space-y-4">
          <h2 className="text-2xl font-bold tracking-tight">{subject.name}</h2>
          <p className="text-sm text-muted-foreground">{subject.topics.length} ta mavzu · {subject.noteCount} ta tayyor qayd{subject.personalCount ? ` · ${subject.personalCount} ta shaxsiy qayd` : ""}</p>
          <ul className="grid gap-3 md:grid-cols-2">
            {subject.topics.map((tp, i) => (
              <li key={tp.id}><button onClick={() => pick({ s: subject.id, t: tp.id })} className="group flex h-full w-full cursor-pointer flex-col rounded-2xl border border-border bg-card p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#34416a]">
                <span className="text-xs text-muted-foreground">{i + 1}-mavzu</span>
                <span className="mt-1 line-clamp-3 flex-1 break-words font-semibold leading-snug">{tp.title}</span>
                <span className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1"><FolderOpen className="h-3.5 w-3.5" />{tp.noteCount} qayd</span>{tp.flagCount > 0 && <span className="inline-flex items-center gap-1 text-amber-300"><CircleHelp className="h-3.5 w-3.5" />{tp.flagCount} tekshiruv</span>}</span>
              </button></li>
            ))}
          </ul>
        </div>
      );
    }
    // list
    if (list.loading && !list.data) return <Spinner label="Qaydlar yuklanmoqda…" />;
    if (list.error) return <div className="space-y-3"><ErrorNote message={list.error} /><Button variant="secondary" size="sm" onClick={list.reload}>Qayta urinish</Button></div>;
    const res = list.data!;
    if (res.total === 0) return <Card className="p-4 sm:p-8"><EmptyState icon={q || imp ? Search : NotebookPen} title={q || imp ? "Hech narsa topilmadi" : origin === "USER" ? "Hozircha shaxsiy qaydlar yo‘q" : "Bu yerda qaydlar yo‘q"} text={q || imp ? "Qidiruv so‘zini yoki filtrni o‘zgartirib ko‘ring." : "Shaxsiy xulosalaringizni shu yerda yozib boring."}
      action={q || imp ? <div className="flex flex-wrap justify-center gap-2">{q && (s || t || origin) && <Button onClick={searchEverywhere}>Hamma qaydlardan qidirish</Button>}<Button variant="secondary" onClick={() => pick({ s: s || null, t: t || null, o: origin || null })}>Filtrlarni tozalash</Button></div> : <Button onClick={() => set({ edit: "new", n: null })}><Plus className="h-4 w-4" />Yangi qayd</Button>} /></Card>;
    return (
      <>
        <p className="text-sm text-muted-foreground" aria-live="polite">{q && scopeName && <>«{scopeName}» ichida · <button onClick={searchEverywhere} className="cursor-pointer text-brand underline-offset-2 hover:underline">hamma qaydlardan qidirish</button> · </>}{res.total} ta qayd topildi{res.notes.length < res.total ? ` (${res.notes.length} tasi ko‘rsatilmoqda)` : ""}</p>
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {res.notes.map((x) => (
            <li key={x.id} className="min-w-0"><Card className={cn("group flex h-full flex-col border-l-4 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#34416a]", x.importance ? IMPORTANCE_STYLE[x.importance].bar : x.origin === "USER" ? "border-l-violet-400" : "")}>
              <button onClick={() => openNote(x.id)} className="min-w-0 flex-1 cursor-pointer rounded-lg text-left">
                <div className="flex flex-wrap items-center gap-1.5">{x.origin === "USER" && <PersonalBadge />}<ImportanceBadge level={x.importance} /></div>
                <p className="mt-2 truncate text-[11px] text-muted-foreground">{[data.subjects.find((a) => a.id === x.subjectId)?.name, x.topicTitle?.split(".")[0]].filter(Boolean).join(" › ")}</p>
                <h3 className="mt-1 line-clamp-2 break-words text-base font-semibold leading-snug">{x.title || "Sarlavhasiz qayd"}</h3>
                <p className="mt-1.5 line-clamp-4 break-words text-sm leading-relaxed text-muted-foreground">{x.excerpt || "Matn yo‘q"}</p>
              </button>
              {x.subtopicTitle && x.subtopicTitle !== x.title && <p className="mt-2 truncate border-t border-border pt-2 text-[11px] text-muted-foreground">{x.subtopicTitle}</p>}
            </Card></li>
          ))}
        </ul>
        {res.notes.length < res.total && <div className="flex justify-center"><Button variant="secondary" onClick={() => setLimit((l) => Math.min(500, l + PAGE))}>Yana ko‘rsatish</Button></div>}
      </>
    );
  })();

  const showToolbar = mode !== "edit" && mode !== "note";
  return (
    <div className="animate-fade-up space-y-5">
      <LegacyBanner onDone={refreshAll} />
      {showToolbar && (
        <div className="space-y-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input type="search" value={qInput} onChange={(e) => setQInput(e.target.value)} aria-label="Qaydlarni qidirish" placeholder="Sarlavha va matn bo‘yicha qidirish…" className="field pl-10" />
            </div>
            <div className="relative lg:w-56">
              <ArrowDownUp className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <select aria-label="Saralash" value={sort} onChange={(e) => set({ sort: e.target.value === "order" ? null : e.target.value, v: mode === "reader" ? "list" : view || null }, false)} className="field pl-9">{SORTS.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}</select>
            </div>
            <Button onClick={() => set({ edit: "new", n: null })}><Plus className="h-4 w-4" />Yangi qayd</Button>
          </div>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Muhimlik bo‘yicha filtr">
            <button onClick={() => set({ imp: null }, false)} aria-pressed={!imp} className={cn("cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors", !imp ? "border-brand/50 bg-brand/15 text-foreground" : "border-border text-muted-foreground hover:text-foreground")}>Barchasi</button>
            {IMPORTANCE_ORDER.map((l) => <button key={l} onClick={() => set({ imp: imp === l ? null : l }, false)} aria-pressed={imp === l} className={cn("cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors", imp === l ? IMPORTANCE_STYLE[l].chip : "border-border text-muted-foreground hover:text-foreground")}>{IMPORTANCE_LABEL[l]}</button>)}
            {t && mode === "list" && <button onClick={() => set({ v: null, q: null, imp: null }, false)} className="ml-auto cursor-pointer text-xs text-brand underline-offset-2 hover:underline">Mavzuni o‘qish rejimida ochish</button>}
            {t && mode === "reader" && <button onClick={() => set({ v: "list" }, false)} className="ml-auto cursor-pointer text-xs text-brand underline-offset-2 hover:underline">Ro‘yxat ko‘rinishi</button>}
          </div>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <button onClick={() => setNavOpen((o) => !o)} aria-expanded={navOpen} className="mb-2 flex w-full cursor-pointer items-center justify-between rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-medium lg:hidden">{topic?.title.slice(0, 40) ?? subject?.name ?? "Fanlar va mavzular"}<ChevronDown className={cn("h-4 w-4 transition-transform", navOpen && "rotate-180")} /></button>
          <div className={cn("max-h-[70vh] overflow-y-auto rounded-2xl border border-border bg-card/60 p-2 lg:block lg:max-h-[calc(100vh-3rem)]", navOpen ? "block" : "hidden")}><NavTree tree={data} s={s} t={t} origin={origin} onPick={pick} /></div>
        </aside>
        <main className="min-w-0 space-y-4">{body}</main>
      </div>
    </div>
  );
}
