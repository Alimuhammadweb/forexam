"use client";

import { ListTree } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorNote, Spinner } from "@/components/ui/states";
import { Button } from "@/components/ui/button";
import { FlagPanel, IMPORTANCE_STYLE, ImportanceBadge, ImportanceLegend, PersonalBadge } from "@/components/notes/note-badges";
import { NoteMarkdown } from "@/components/notes/note-markdown";
import { useFetch } from "@/lib/notes-client";

import type { Note, NoteImportanceKey, NoteSummary, TopicReader as Reader } from "@/lib/note-types";
import { cn } from "@/lib/utils";

/** Chapter reader: Topic → Subtopic → Notes, in the order of the lectures, with verification flags under each subtopic. */
export function TopicReader({ topicId, importance, onOpenNote }: { topicId: string; importance: NoteImportanceKey | null; onOpenNote: (id: string) => void }) {
  const r = useFetch<{ topic: Reader }>(`/api/notes/topic/${encodeURIComponent(topicId)}${importance ? `?importance=${importance}` : ""}`);
  const mine = useFetch<{ notes: NoteSummary[] }>(`/api/notes?topicId=${encodeURIComponent(topicId)}&origin=USER&sort=newest&limit=100`);
  if (r.loading) return <Spinner label="Mavzu yuklanmoqda…" />;
  if (r.error || !r.data) return <div className="space-y-3"><ErrorNote message={r.error ?? "Mavzuni yuklab bo‘lmadi."} /><Button variant="secondary" size="sm" onClick={r.reload}>Qayta urinish</Button></div>;
  const t = r.data.topic;
  const total = t.subtopics.reduce((n, s) => n + s.notes.length, 0);
  const flagTotal = t.subtopics.reduce((n, s) => n + s.flags.length, 0);

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_15rem]">
      <div className="min-w-0 space-y-6">
        <header className="space-y-2">
          <h2 className="break-words text-2xl font-bold leading-snug tracking-tight">{t.title}</h2>
          {t.source && <p className="text-xs text-muted-foreground">Manba: {t.source}</p>}
          <p className="text-sm text-muted-foreground">{t.subtopics.length} ta kichik mavzu · {total} ta qayd{flagTotal ? ` · ${flagTotal} ta tekshiruv bandi` : ""}</p>
        </header>
        <ImportanceLegend />
        {t.subtopics.map((s, i) => (
          <section key={s.id} id={`s-${i + 1}`} aria-labelledby={`h-${i + 1}`} className="scroll-mt-24 space-y-3">
            <h3 id={`h-${i + 1}`} className="flex items-baseline gap-3 border-b border-border pb-2 text-lg font-semibold"><span className="text-sm text-muted-foreground">{i + 1}.</span><span className="break-words">{s.title}</span></h3>
            {s.notes.length === 0 ? <p className="rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">{importance ? "Bu darajada qayd yo‘q." : "Bu kichik mavzuda faqat tekshiruv bandlari bor."}</p>
              : s.notes.map((n) => <NoteBlock key={n.id} note={n} subtopicTitle={s.title} onOpen={() => onOpenNote(n.id)} />)}
            <FlagPanel flags={s.flags} />
          </section>
        ))}
        {(mine.data?.notes.length ?? 0) > 0 && (
          <section className="space-y-3">
            <h3 className="border-b border-border pb-2 text-lg font-semibold">Shu mavzudagi shaxsiy qaydlarim</h3>
            <ul className="grid gap-3 md:grid-cols-2">
              {mine.data!.notes.map((n) => (
                <li key={n.id}><button onClick={() => onOpenNote(n.id)} className="w-full cursor-pointer rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-[#34416a]"><PersonalBadge /><p className="mt-2 font-semibold">{n.title || "Sarlavhasiz qayd"}</p><p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{n.excerpt}</p></button></li>
              ))}
            </ul>
          </section>
        )}
        {t.subtopics.length === 0 && <EmptyState title="Bu mavzuda qaydlar yo‘q" />}
      </div>
      <nav aria-label="Mavzu mundarijasi" className="hidden xl:block">
        <div className="sticky top-6 max-h-[calc(100vh-3rem)] overflow-y-auto rounded-2xl border border-border bg-card/60 p-3">
          <p className="mb-2 flex items-center gap-2 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"><ListTree className="h-3.5 w-3.5" />Mundarija</p>
          <ol className="space-y-0.5">{t.subtopics.map((s, i) => <li key={s.id}><a href={`#s-${i + 1}`} className="block rounded-lg px-2 py-1.5 text-[13px] leading-snug text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground">{i + 1}. {s.title}</a></li>)}</ol>
        </div>
      </nav>
    </div>
  );
}

function NoteBlock({ note, subtopicTitle, onOpen }: { note: Note; subtopicTitle: string; onOpen: () => void }) {
  const showTitle = note.title && note.title !== subtopicTitle;
  return (
    <Card className={cn("border-l-4 p-4 sm:p-5", note.importance ? IMPORTANCE_STYLE[note.importance].bar : "")}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <ImportanceBadge level={note.importance} />
        {showTitle && <h4 className="break-words text-base font-semibold">{note.title}</h4>}
        <button onClick={onOpen} className="ml-auto cursor-pointer text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline" aria-label={`Alohida ochish: ${note.title}`}>Alohida ochish</button>
      </div>
      <NoteMarkdown content={note.content} />
      {note.source && <p className="mt-3 border-t border-border pt-2 text-[11px] text-muted-foreground">Manba: {note.source}</p>}
    </Card>
  );
}
