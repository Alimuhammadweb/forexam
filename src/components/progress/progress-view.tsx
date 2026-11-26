"use client";
import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, BookOpenCheck, CheckCircle2, ClipboardCheck, Clock, History, ListChecks, Target, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, SectionTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ProgressBar } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/states";
import { resetProgress, useHydrated, useProgress } from "@/lib/storage";
import { attemptAccuracy, overallStats, subjectStats, topicStats } from "@/lib/stats";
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
  const progress = useProgress();
  const ready = useHydrated();
  const [confirmReset, setConfirmReset] = useState(false);
  const o = overallStats(progress);
  const total = subjects.reduce((n, s) => n + s.questionCount, 0);
  const topics = topicStats(progress);
  const weak = topics.filter((t) => t.accuracy < 70 && t.answered >= 3);
  const slugById = new Map(subjects.map((s) => [s.id, s.slug]));
  const history = progress.attempts.slice(0, 10);
  const trend = [...progress.attempts.slice(0, 10)].reverse();

  if (!ready) return <div className="py-24 text-center text-sm text-muted-foreground">Loading your progress…</div>;

  if (progress.attempts.length === 0) {
    return (
      <div className="animate-fade-up space-y-4">
        <Card className="p-4 sm:p-8">
          <EmptyState icon={History} title="No progress yet" text="Finish a quiz or an exam and your statistics, topic performance, and history will show up here. Everything is saved on this device."
            action={<div className="flex gap-2"><Link href="/quiz" className={buttonVariants({})}>Start a quiz</Link><Link href="/exam" className={buttonVariants({ variant: "secondary" })}>Take an exam</Link></div>} />
        </Card>
      </div>
    );
  }

  return (
    <div className="animate-fade-up space-y-8">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={BookOpenCheck} label="Questions attempted" value={String(o.answered)} sub={`${o.completed} unique of ${total} in the bank`} tone="bg-primary/12 text-primary" />
        <Kpi icon={Target} label="Overall accuracy" value={o.accuracy === null ? "—" : `${o.accuracy}%`} sub={`${o.correct} correct · ${o.incorrect} incorrect`} tone="bg-accent/12 text-accent" />
        <Kpi icon={Clock} label="Total study time" value={formatDuration(o.studySeconds)} sub={`${o.attempts} session${o.attempts === 1 ? "" : "s"}`} tone="bg-warning/12 text-warning" />
        <Kpi icon={CheckCircle2} label="Bank completion" value={`${pct(o.completed, total)}%`} sub={`${o.completed} / ${total} questions`} tone="bg-success/12 text-success" />
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="p-6 lg:col-span-2">
          <h3 className="font-semibold">Correct vs incorrect</h3>
          <p className="text-sm text-muted-foreground">All answered questions</p>
          <div className="mt-5 flex h-4 overflow-hidden rounded-full bg-muted">
            <div className="bg-success transition-all duration-700" style={{ width: `${pct(o.correct, o.answered)}%` }} />
            <div className="bg-danger transition-all duration-700" style={{ width: `${pct(o.incorrect, o.answered)}%` }} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-success/10 p-3"><p className="text-xs text-muted-foreground">Correct</p><p className="text-2xl font-bold text-success">{o.correct}</p></div>
            <div className="rounded-xl bg-danger/10 p-3"><p className="text-xs text-muted-foreground">Incorrect</p><p className="text-2xl font-bold text-danger">{o.incorrect}</p></div>
          </div>
        </Card>

        <Card className="p-6 lg:col-span-3">
          <h3 className="font-semibold">Accuracy by session</h3>
          <p className="text-sm text-muted-foreground">Your last {trend.length} quiz and exam attempts, oldest to newest</p>
          <div className="mt-5 flex h-40 items-end gap-2" role="img" aria-label="Accuracy of recent sessions">
            {trend.map((a) => {
              const v = attemptAccuracy(a);
              return (
                <div key={a.id} className="group flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${a.subjectName} · ${v}%`}>
                  <span className="text-[11px] font-semibold text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">{v}%</span>
                  <div className={cn("w-full max-w-10 rounded-t-lg transition-all duration-500", a.kind === "exam" ? "bg-gradient-to-t from-primary to-accent" : "bg-primary/70")} style={{ height: `${Math.max(v, 3)}%` }} />
                  <span className="text-[10px] text-muted-foreground">{a.kind === "exam" ? "Exam" : "Quiz"}</span>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <section>
        <SectionTitle title="Subject progress" />
        <div className="grid gap-4 md:grid-cols-2">
          {subjects.map((s) => {
            const st = subjectStats(progress, s); const th = themeFor(s.color); const Icon = iconFor(s.icon);
            return (
              <Card key={s.id} className="p-5">
                <div className="flex items-center gap-3">
                  <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", th.iconWrap)}><Icon className={cn("h-5 w-5", th.icon)} /></span>
                  <div className="min-w-0 flex-1"><p className="truncate font-semibold">{s.name}</p><p className="text-xs text-muted-foreground">{st.completed} / {s.questionCount} questions completed</p></div>
                  <span className={cn("text-lg font-bold", st.accuracy === null ? "text-muted-foreground" : accTone(st.accuracy))}>{st.accuracy === null ? "—" : `${st.accuracy}%`}</span>
                </div>
                <ProgressBar value={st.progress} className="mt-4" barClassName={th.bar} label={`${s.name} completion`} />
                <p className="mt-1.5 text-xs text-muted-foreground">{st.progress}% complete · accuracy based on {st.answered} answers</p>
              </Card>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <SectionTitle title="Topic performance" />
          <Card className="divide-y divide-border">
            {topics.length === 0 ? <EmptyState title="No topic data yet" className="border-0" /> : [...topics].reverse().map((t) => (
              <div key={t.topicId} className="p-4">
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <div className="min-w-0"><p className="truncate text-sm font-semibold">{t.topicName}</p><p className="truncate text-xs text-muted-foreground">{t.subjectName} · {t.correct}/{t.answered} correct</p></div>
                  <span className={cn("text-sm font-bold", accTone(t.accuracy))}>{t.accuracy}%</span>
                </div>
                <ProgressBar value={t.accuracy} barClassName={accBar(t.accuracy)} className="h-1.5" label={`${t.topicName} accuracy`} />
              </div>
            ))}
          </Card>
        </section>

        <section>
          <SectionTitle title="Areas to improve" />
          {weak.length === 0 ? (
            <Card className="p-2"><EmptyState icon={CheckCircle2} title="No weak areas detected" text="Topics below 70% accuracy (with at least 3 answers) will be listed here." className="border-0" /></Card>
          ) : (
            <div className="space-y-3">
              {weak.map((t) => (
                <Card key={t.topicId} className="flex items-center gap-4 border-warning/30 p-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning/12 text-warning"><AlertTriangle className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{t.topicName}</p><p className="truncate text-xs text-muted-foreground">{t.subjectName} · {t.accuracy}% accuracy</p></div>
                  <Link href={`/quiz?subject=${slugById.get(t.subjectId) ?? ""}&topic=${t.topicId}`} className={buttonVariants({ size: "sm", variant: "secondary" })}>Practice</Link>
                </Card>
              ))}
            </div>
          )}
        </section>
      </div>

      <section>
        <SectionTitle title="Recent history" />
        <Card className="divide-y divide-border">
          {history.map((a) => {
            const acc = attemptAccuracy(a); const Icon = a.kind === "exam" ? ClipboardCheck : ListChecks;
            return (
              <div key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4">
                <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", a.kind === "exam" ? "bg-accent/12 text-accent" : "bg-primary/12 text-primary")}><Icon className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1 basis-40"><p className="truncate text-sm font-semibold">{a.kind === "exam" ? "Exam" : "Quiz"} · {a.subjectName}</p><p className="truncate text-xs text-muted-foreground">{a.topicName ?? a.title} · {timeAgo(a.finishedAt)}</p></div>
                <p className="text-sm text-muted-foreground">{a.correct}/{a.total} · {formatDuration(a.durationSeconds)}</p>
                <span className={cn("w-14 text-right text-sm font-bold", accTone(acc))}>{acc}%</span>
              </div>
            );
          })}
        </Card>
      </section>

      <div className="flex justify-end">
        <Button variant="ghost" size="sm" onClick={() => setConfirmReset(true)}><Trash2 className="h-4 w-4" />Reset all progress</Button>
      </div>
      <ConfirmDialog open={confirmReset} tone="danger" title="Reset all progress?" confirmLabel="Reset progress" onCancel={() => setConfirmReset(false)} onConfirm={() => { resetProgress(); setConfirmReset(false); }}>
        This permanently deletes your quiz history, exam history, and any unfinished quiz from this device. It can’t be undone.
      </ConfirmDialog>
    </div>
  );
}
