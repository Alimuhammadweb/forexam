import { CircleHelp, CircleCheck, Info, SearchX, StickyNote } from "lucide-react";
import { IMPORTANCE_HINT, IMPORTANCE_LABEL, IMPORTANCE_ORDER } from "@/lib/note-text";
import type { FlagInfo, NoteFlagStatusKey, NoteImportanceKey } from "@/lib/note-types";
import { InlineMarkdown } from "@/components/notes/note-markdown";
import { cn } from "@/lib/utils";

export const IMPORTANCE_STYLE: Record<NoteImportanceKey, { chip: string; bar: string; dot: string }> = {
  MUST_MEMORIZE: { chip: "border-rose-400/40 bg-rose-400/12 text-rose-300", bar: "border-l-rose-400", dot: "bg-rose-400" },
  IMPORTANT: { chip: "border-amber-400/40 bg-amber-400/12 text-amber-300", bar: "border-l-amber-400", dot: "bg-amber-400" },
  UNDERSTAND: { chip: "border-emerald-400/40 bg-emerald-400/12 text-emerald-300", bar: "border-l-emerald-400", dot: "bg-emerald-400" },
};

export function ImportanceBadge({ level, className }: { level: NoteImportanceKey | null; className?: string }) {
  if (!level) return null;
  return <span title={IMPORTANCE_HINT[level]} className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide", IMPORTANCE_STYLE[level].chip, className)}><i className={cn("h-1.5 w-1.5 rounded-full", IMPORTANCE_STYLE[level].dot)} />{IMPORTANCE_LABEL[level]}</span>;
}

export function PersonalBadge() {
  return <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/40 bg-violet-400/12 px-2.5 py-0.5 text-[11px] font-semibold text-violet-300"><StickyNote className="h-3 w-3" />Shaxsiy</span>;
}

export function ImportanceLegend() {
  return (
    <ul className="grid gap-2 sm:grid-cols-3" aria-label="Muhimlik darajalari">
      {IMPORTANCE_ORDER.map((l) => (
        <li key={l} className={cn("rounded-xl border bg-card/60 px-3 py-2 text-xs text-muted-foreground", IMPORTANCE_STYLE[l].chip.split(" ")[0])}>
          <ImportanceBadge level={l} /><p className="mt-1.5">{IMPORTANCE_HINT[l]}</p>
        </li>
      ))}
    </ul>
  );
}

export const FLAG_META: Record<NoteFlagStatusKey, { label: string; hint: string; icon: typeof Info; cls: string }> = {
  UNRESOLVED: { label: "Tasdiqlash kerak", hint: "Manbada noaniq yoki ziddiyatli — oʻqituvchi/darslikdan tekshiring", icon: CircleHelp, cls: "border-amber-400/40 bg-amber-400/8 text-amber-300" },
  MISSING: { label: "Manbada yoʻq", hint: "Taqdim etilgan materiallarda bu maʼlumot yoʻq", icon: SearchX, cls: "border-rose-400/40 bg-rose-400/8 text-rose-300" },
  CORRECTED: { label: "Kod bilan tekshirilgan", hint: "Kod ishga tushirib tekshirildi; konspektda tekshirilgan qiymat berilgan", icon: CircleCheck, cls: "border-emerald-400/40 bg-emerald-400/8 text-emerald-300" },
  INFO: { label: "Eslatma", hint: "Maʼlumot uchun", icon: Info, cls: "border-blue-400/40 bg-blue-400/8 text-blue-300" },
};

export function FlagItem({ flag }: { flag: FlagInfo }) {
  const m = FLAG_META[flag.status]; const Icon = m.icon;
  return (
    <li className={cn("rounded-xl border px-4 py-3 text-sm", m.cls.split(" ").slice(0, 2).join(" "))}>
      <div className="flex flex-wrap items-center gap-2">
        <span title={m.hint} className={cn("inline-flex items-center gap-1.5 text-xs font-semibold", m.cls.split(" ")[2])}><Icon className="h-3.5 w-3.5" />{m.label}</span>
        {flag.listNo != null && <span className="text-[11px] text-muted-foreground">Tekshiruv roʻyxati № {flag.listNo}</span>}
      </div>
      <p className="mt-1.5 break-words leading-relaxed text-[#cfd7f0]"><InlineMarkdown text={flag.text} /></p>
      {flag.resolution && <p className="mt-1.5 break-words text-xs leading-relaxed text-muted-foreground">{flag.resolution}</p>}
      {flag.source && <p className="mt-1 text-[11px] text-muted-foreground">Manba: {flag.source}</p>}
    </li>
  );
}

export function FlagPanel({ flags, defaultOpen = false }: { flags: FlagInfo[]; defaultOpen?: boolean }) {
  if (flags.length === 0) return null;
  const open = flags.filter((f) => f.status === "UNRESOLVED" || f.status === "MISSING").length;
  return (
    <details open={defaultOpen} className="group rounded-xl border border-border bg-card/50">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <span>Tekshirish kerak boʻlgan joylar <span className="text-muted-foreground">({flags.length}{open ? `, shundan ${open} tasi ochiq` : ""})</span></span>
        <span aria-hidden className="text-muted-foreground transition-transform group-open:rotate-180">▾</span>
      </summary>
      <ul className="space-y-2 border-t border-border p-3">{flags.map((f) => <FlagItem key={f.id} flag={f} />)}</ul>
    </details>
  );
}
