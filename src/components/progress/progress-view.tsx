"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, BookOpenCheck, CheckCircle2, ClipboardCheck, Clock, History, ListChecks, Target, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, SectionTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ProgressBar } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/states";
import { resetProgress, useHydrated, useProgress } from "@/lib/storage";
import { attemptAccuracy, overallStats, scopeToCatalog, subjectStats, topicStats } from "@/lib/stats";
import { iconFor, themeFor } from "@/lib/theme";
import { cn, formatDuration, pct, timeAgo } from "@/lib/utils";
import type { SubjectInfo } from "@/lib/types";

const accTone = (a: number) => (a >= 70 ? "text-success" : a >= 40 ? "text-warning" : "text-danger");
const accBar = (a: number) => (a >= 70 ? "bg-success" : a >= 40 ? "bg-warning" : "bg-danger");

function Kpi({ icon: Icon, label, value, sub, tone }: { icon: typeof Target; label: string; value: string; sub: string; tone: string }) {
  return (
    <Card className="flex items-center gap-4 p-5">
      <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", tone)}><Icon className="h-6 w-6" /></span>
      <div className="min-w-0"><p className="text-sm text-muted-foreground">{label}</p><p className="text-2xl font-bold tracking-tight">{value}</p><p className="truncate text-xs text-muted-foreground">{sub}</p></div>
    </Card>
  );
}

export function ProgressView({ subjects }: { subjects: SubjectInfo[] }) {
  const rawProgress = useProgress();
  const progress = useMemo(() => scopeToCatalog(rawProgress, subjects), [rawProgress, subjects]);
  const ready = useHydrated();
  const [confirmReset, setConfirmReset] = useState(false);
  const o = overallStats(progress);
  const total = subjects.reduce((n, s) => n + s.questionCount, 0);
  const topics = topicStats(progress);
  const weak = topics.filter((t) => t.accuracy < 70 && t.answered >= 3);
  const slugById = new Map(subjects.map((s) => [s.id, s.slug]));
  const history = progress.attempts.slice(0, 10);
  const trend = [...progress.attempts.slice(0, 10)].reverse();

  if (!ready) return <div className="py-24 text-center text-sm text-muted-foreground">Natijalaringiz yuklanmoqda…</div>;

  if (progress.attempts.length === 0) {
    return (
      <div className="animate-fade-up space-y-4">
        <Card className="p-4 sm:p-8">
          <EmptyState icon={History} title="Hozircha natijalar yo‘q" text="Test yoki imtihonni yakunlang — statistika, mavzular bo‘yicha natijalar va tarix shu yerda ko‘rinadi. Hammasi shu qurilmada saqlanadi."
            action={<div className="flex gap-2"><Link href="/quiz" className={buttonVariants({})}>Testni boshlash</Link><Link href="/exam" className={buttonVariants({ variant: "secondary" })}>Imtihon topshirish</Link></div>} />
        </Card>
      </div>
    );
  }

  return (
    <div className="animate-fade-up space-y-8">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={BookOpenCheck} label="Ishlangan urinishlar" value={String(o.answered)} sub={`bankdagi ${total} tadan ${o.completed} tasi noyob`} tone="bg-primary/15 text-brand" />
        <Kpi icon={Target} label="Umumiy aniqlik" value={o.accuracy === null ? "—" : `${o.accuracy}%`} sub={`${o.correct} to‘g‘ri · ${o.incorrect} noto‘g‘ri`} tone="bg-accent/15 text-accent-text" />
        <Kpi icon={Clock} label="Jami o‘qish vaqti" value={formatDuration(o.studySeconds)} sub={`${o.attempts} ta mashg‘ulot`} tone="bg-warning/12 text-warning" />
        <Kpi icon={CheckCircle2} label="Bank bajarilishi" value={`${pct(o.completed, total)}%`} sub={`${o.completed} / ${total} savol`} tone="bg-success/12 text-success" />
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="p-6 lg:col-span-2">
          <h3 className="font-semibold">To‘g‘ri va noto‘g‘ri javoblar</h3>
          <p className="text-sm text-muted-foreground">Javob berilgan barcha savollar</p>
          <div className="mt-5 flex h-4 overflow-hidden rounded-full bg-muted">
            <div className="bg-success transition-all duration-700" style={{ width: `${pct(o.correct, o.answered)}%` }} />
            <div className="bg-danger transition-all duration-700" style={{ width: `${pct(o.incorrect, o.answered)}%` }} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-success/10 p-3"><p className="text-xs text-muted-foreground">To‘g‘ri</p><p className="text-2xl font-bold text-success">{o.correct}</p></div>
            <div className="rounded-xl bg-danger/10 p-3"><p className="text-xs text-muted-foreground">Noto‘g‘ri</p><p className="text-2xl font-bold text-danger">{o.incorrect}</p></div>
          </div>
        </Card>

        <Card className="p-6 lg:col-span-3">
          <h3 className="font-semibold">Mashg‘ulotlar bo‘yicha aniqlik</h3>
          <p className="text-sm text-muted-foreground">So‘nggi {trend.length} ta test va imtihon, eskidan yangiga</p>
          <div className="mt-5 flex h-40 items-end gap-2" role="img" aria-label="So‘nggi mashg‘ulotlar aniqligi">
            {trend.map((a) => {
              const v = attemptAccuracy(a);
              return (
                <div key={a.id} className="group flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${a.subjectName} · ${v}%`}>
                  <span className="text-[11px] font-semibold text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">{v}%</span>
                  <div className={cn("w-full max-w-10 rounded-t-lg transition-all duration-500", a.kind === "exam" ? "bg-gradient-to-t from-primary to-accent" : "bg-primary/70")} style={{ height: `${Math.max(v, 3)}%` }} />
                  <span className="text-[10px] text-muted-foreground">{a.kind === "exam" ? "Imtihon" : "Test"}</span>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <section>
        <SectionTitle title="Fanlar bo‘yicha jarayon" />
        <div className="grid gap-4 md:grid-cols-2">
          {subjects.map((s) => {
            const st = subjectStats(progress, s); const th = themeFor(s.color); const Icon = iconFor(s.icon);
            return (
              <Card key={s.id} className="p-5">
                <div className="flex items-center gap-3">
                  <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", th.iconWrap)}><Icon className={cn("h-5 w-5", th.icon)} /></span>
                  <div className="min-w-0 flex-1"><p className="truncate font-semibold">{s.name}</p><p className="text-xs text-muted-foreground">{st.completed} / {s.questionCount} savol ishlangan</p></div>
                  <span className={cn("text-lg font-bold", st.accuracy === null ? "text-muted-foreground" : accTone(st.accuracy))}>{st.accuracy === null ? "—" : `${st.accuracy}%`}</span>
                </div>
                <ProgressBar value={st.progress} className="mt-4" barClassName={th.bar} label={`${s.name} bajarilishi`} />
                <p className="mt-1.5 text-xs text-muted-foreground">{st.progress}% bajarilgan · aniqlik {st.answered} ta javobga asoslangan</p>
              </Card>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <SectionTitle title="Mavzular bo‘yicha natijalar" />
          <Card className="divide-y divide-border">
            {topics.length === 0 ? <EmptyState title="Mavzular bo‘yicha ma’lumot hali yo‘q" className="border-0" /> : [...topics].reverse().map((t) => (
              <div key={t.topicId} className="p-4">
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <div className="min-w-0"><p className="truncate text-sm font-semibold">{t.topicName}</p><p className="truncate text-xs text-muted-foreground">{t.subjectName} · {t.correct}/{t.answered} to‘g‘ri</p></div>
                  <span className={cn("text-sm font-bold", accTone(t.accuracy))}>{t.accuracy}%</span>
                </div>
                <ProgressBar value={t.accuracy} barClassName={accBar(t.accuracy)} className="h-1.5" label={`${t.topicName} aniqligi`} />
              </div>
            ))}
          </Card>
        </section>

        <section>
          <SectionTitle title="Yaxshilash kerak bo‘lgan mavzular" />
          {weak.length === 0 ? (
            <Card className="p-2"><EmptyState icon={CheckCircle2} title="Zaif mavzular aniqlanmadi" text="Aniqligi 70% dan past (kamida 3 ta javobli) mavzular shu yerda ko‘rsatiladi." className="border-0" /></Card>
          ) : (
            <div className="space-y-3">
              {weak.map((t) => (
                <Card key={t.topicId} className="flex items-center gap-4 border-warning/30 p-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning/12 text-warning"><AlertTriangle className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{t.topicName}</p><p className="truncate text-xs text-muted-foreground">{t.subjectName} · {t.accuracy}% aniqlik</p></div>
                  <Link href={`/quiz?subject=${slugById.get(t.subjectId) ?? ""}&topic=${t.topicId}`} className={buttonVariants({ size: "sm", variant: "secondary" })}>Mashq qilish</Link>
                </Card>
              ))}
            </div>
          )}
        </section>
      </div>

      <section>
        <SectionTitle title="So‘nggi tarix" />
        <Card className="divide-y divide-border">
          {history.map((a) => {
            const acc = attemptAccuracy(a); const Icon = a.kind === "exam" ? ClipboardCheck : ListChecks;
            return (
              <div key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4">
                <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", a.kind === "exam" ? "bg-accent/15 text-accent-text" : "bg-primary/15 text-brand")}><Icon className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1 basis-40"><p className="truncate text-sm font-semibold">{a.kind === "exam" ? "Imtihon" : "Test"} · {a.subjectName}</p><p className="truncate text-xs text-muted-foreground">{a.topicName ?? a.title} · {timeAgo(a.finishedAt)}</p></div>
                <p className="text-sm text-muted-foreground">{a.correct}/{a.total} · {formatDuration(a.durationSeconds)}</p>
                <span className={cn("w-14 text-right text-sm font-bold", accTone(acc))}>{acc}%</span>
              </div>
            );
          })}
        </Card>
      </section>

      <div className="flex justify-end">
        <Button variant="ghost" size="sm" onClick={() => setConfirmReset(true)}><Trash2 className="h-4 w-4" />Barcha natijalarni tozalash</Button>
      </div>
      <ConfirmDialog open={confirmReset} tone="danger" title="Barcha natijalar tozalansinmi?" confirmLabel="Tozalash" onCancel={() => setConfirmReset(false)} onConfirm={() => { resetProgress(); setConfirmReset(false); }}>
        Bu amal test va imtihon tarixini hamda tugallanmagan testni shu qurilmadan butunlay o‘chiradi. Qaydlaringiz o‘chirilmaydi. Bu amalni bekor qilib bo‘lmaydi.
      </ConfirmDialog>
    </div>
  );
}
