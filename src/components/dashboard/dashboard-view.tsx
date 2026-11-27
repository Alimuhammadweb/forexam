"use client";
import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ClipboardCheck, Clock, HardDrive, ListChecks, PlayCircle, Target, BookOpenCheck, History } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, SectionTitle } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/states";
import { StudyIllustration } from "@/components/shared/study-illustration";
import { useHydrated, useProgress } from "@/lib/storage";
import { overallStats, scopeToCatalog, subjectStats } from "@/lib/stats";
import { iconFor, themeFor } from "@/lib/theme";
import { cn, formatDuration, pct, timeAgo } from "@/lib/utils";
import type { SubjectInfo } from "@/lib/types";

function StatCard({ icon: Icon, label, value, hint, tone, bar }: { icon: typeof Target; label: string; value: string; hint: string; tone: string; bar?: number }) {
  return (
    <Card className="group relative overflow-hidden p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-1 text-3xl font-bold tracking-tight">{value}</p>
        </div>
        <span className={cn("flex h-11 w-11 items-center justify-center rounded-xl transition-transform group-hover:scale-110", tone)}><Icon className="h-5 w-5" /></span>
      </div>
      {bar !== undefined ? <ProgressBar value={bar} className="mt-4 h-1.5" /> : <div className="mt-4 h-1.5" />}
      <p className="mt-2 text-xs text-muted-foreground">{hint}</p>
    </Card>
  );
}

export function DashboardView({ subjects }: { subjects: SubjectInfo[] }) {
  const rawProgress = useProgress();
  const progress = useMemo(() => scopeToCatalog(rawProgress, subjects), [rawProgress, subjects]);
  const ready = useHydrated();
  const o = overallStats(progress);
  const total = subjects.reduce((n, s) => n + s.questionCount, 0);
  const active = progress.activeQuiz;
  const activeAnswered = active ? Object.keys(active.results).length : 0;
  const recent = progress.attempts.slice(0, 5);
  const firstWithQuestions = subjects.find((s) => s.counts.total > 0);

  return (
    <div className="space-y-8">
      <section className="animate-fade-up relative overflow-hidden rounded-3xl border border-[#26346b] bg-gradient-to-br from-[#0d1530] via-[#13226a] to-[#2d1b6b] p-6 text-foreground shadow-lift sm:p-10">
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-accent/30 blur-3xl" />
        <div className="relative flex items-center justify-between gap-6">
          <div className="max-w-lg">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Xush kelibsiz!</h2>
            <p className="mt-2 text-base text-[#c3cdf5] sm:text-lg">Yakuniy imtihonlarga tayyorgarlikni boshlaymizmi?</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={firstWithQuestions ? `/quiz?subject=${firstWithQuestions.slug}` : "/quiz"} className={buttonVariants({ size: "lg" })}>Testni boshlash <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/exam" className={cn(buttonVariants({ variant: "secondary", size: "lg" }), "border-white/20 bg-white/8 hover:bg-white/15")}>Imtihon rejimi</Link>
            </div>
          </div>
          <StudyIllustration className="hidden h-52 w-auto shrink-0 md:block lg:h-60" />
        </div>
      </section>

      <section aria-label="Statistika" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={BookOpenCheck} label="Jami savollar" value={String(total)} hint={`${subjects.length} ta fan bo‘yicha`} tone="bg-primary/15 text-brand" />
        <StatCard icon={CheckCircle2} label="Ishlangan savollar" value={ready ? String(o.completed) : "—"} hint={ready ? `Savollar bankining ${pct(o.completed, total)}%` : "Yuklanmoqda…"} tone="bg-success/12 text-success" bar={ready ? pct(o.completed, total) : 0} />
        <StatCard icon={Target} label="Umumiy aniqlik" value={ready ? (o.accuracy === null ? "—" : `${o.accuracy}%`) : "—"} hint={o.answered ? `${o.answered} ta javobdan ${o.correct} tasi to‘g‘ri` : "Aniqlikni ko‘rish uchun savollarga javob bering"} tone="bg-accent/15 text-accent-text" bar={o.accuracy ?? 0} />
        <StatCard icon={Clock} label="O‘qish vaqti" value={ready ? formatDuration(o.studySeconds) : "—"} hint={o.attempts ? `${o.attempts} ta mashg‘ulot yakunlangan` : "Hozircha mashg‘ulotlar yo‘q"} tone="bg-warning/12 text-warning" />
      </section>

      <section>
        <SectionTitle title="Fanni tanlang" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {subjects.map((s) => {
            const t = themeFor(s.color);
            const Icon = iconFor(s.icon);
            const st = subjectStats(progress, s);
            return (
              <Card key={s.id} className="group flex flex-col overflow-hidden p-5 transition-all duration-200 hover:-translate-y-1 hover:shadow-lift">
                <div className={cn("-mx-5 -mt-5 mb-4 h-1.5 bg-gradient-to-r", t.gradient)} />
                <div className="flex items-start gap-3">
                  <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-transform group-hover:scale-110", t.iconWrap)}><Icon className={cn("h-6 w-6", t.icon)} /></span>
                  <h3 className="text-[15px] font-semibold leading-snug">{s.name}</h3>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                  <div><dt className="text-xs text-muted-foreground">Savollar</dt><dd className="font-semibold">{s.questionCount}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Ishlangan</dt><dd className="font-semibold">{ready ? st.completed : "—"}</dd></div>
                </dl>
                <ProgressBar value={ready ? st.progress : 0} className="mt-3" barClassName={t.bar} label={`${s.name} bo‘yicha jarayon`} />
                <div className="mt-2 flex justify-between text-xs text-muted-foreground">
                  <span>{ready ? st.progress : 0}% bajarilgan</span>
                  <span>Aniqlik: <span className="font-semibold text-foreground">{ready && st.accuracy !== null ? `${st.accuracy}%` : "—"}</span></span>
                </div>
                <Link href={`/quiz?subject=${s.slug}`} className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "mt-5 w-full justify-between group-hover:border-primary/40")}>
                  Boshlash <ArrowRight className="h-4 w-4" />
                </Link>
              </Card>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="lg:col-span-3">
          <SectionTitle title="O‘qishni davom ettirish" />
          {ready && active ? (
            <Card className="relative overflow-hidden p-6">
              <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-primary/10 blur-2xl" />
              <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-brand">Tugallanmagan test</p>
                  <h3 className="mt-1 text-xl font-bold leading-snug">{active.subjectName}</h3>
                  <p className="text-sm text-muted-foreground">Mavzu: {active.topicName ?? "Barcha mavzular"}</p>
                  <div className="mt-4 flex items-center gap-3">
                    <ProgressBar value={pct(activeAnswered, active.questions.length)} className="flex-1" label="Test jarayoni" />
                    <span className="text-sm font-semibold">{activeAnswered}/{active.questions.length}</span>
                  </div>
                </div>
                <Link href="/quiz?resume=1" className={cn(buttonVariants({ size: "lg" }))}><PlayCircle className="h-5 w-5" />Davom ettirish</Link>
              </div>
            </Card>
          ) : (
            <Card className="p-2">
              <EmptyState icon={ListChecks} title="Hozircha tugallanmagan test yo‘q" text="Testni yarim qoldirsangiz, uni shu yerdan davom ettirishingiz mumkin."
                action={<Link href="/quiz" className={buttonVariants({ size: "sm" })}>Testlarni ko‘rish</Link>} />
            </Card>
          )}
        </section>

        <section className="lg:col-span-2">
          <SectionTitle title="So‘nggi faoliyat" action={recent.length > 0 && <Link href="/progress" className="text-sm font-medium text-brand hover:underline">Barchasini ko‘rish</Link>} />
          <Card className="divide-y divide-border">
            {ready && recent.length > 0 ? recent.map((a) => {
              const acc = pct(a.correct, a.total);
              const Icon = a.kind === "exam" ? ClipboardCheck : ListChecks;
              return (
                <div key={a.id} className="flex items-center gap-3 p-4">
                  <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", a.kind === "exam" ? "bg-accent/15 text-accent-text" : "bg-primary/15 text-brand")}><Icon className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{a.kind === "exam" ? "Imtihon" : "Test"} · {a.subjectName}</p>
                    <p className="truncate text-xs text-muted-foreground">{a.topicName ?? a.title} · {timeAgo(a.finishedAt)}</p>
                  </div>
                  <span className={cn("rounded-lg px-2.5 py-1 text-sm font-bold", acc >= 70 ? "bg-success/12 text-success" : acc >= 40 ? "bg-warning/12 text-warning" : "bg-danger/12 text-danger")}>{acc}%</span>
                </div>
              );
            }) : <EmptyState icon={History} title="Hozircha faoliyat yo‘q" text="Yakunlangan testlar va imtihonlar shu yerda ko‘rinadi." className="border-0" />}
          </Card>
        </section>
      </div>

      <p className="flex items-center justify-center gap-2 text-center text-xs text-muted-foreground"><HardDrive className="h-3.5 w-3.5" />Natijalaringiz faqat shu qurilmada saqlanadi. Brauzer ma’lumotlarini tozalasangiz, ular o‘chib ketadi.</p>
    </div>
  );
}
