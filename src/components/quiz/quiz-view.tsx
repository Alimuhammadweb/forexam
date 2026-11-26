"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, Clock, Loader2, PlayCircle, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, SectionTitle } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { EmptyState, ErrorNote } from "@/components/ui/states";
import { QuizRunner } from "@/components/quiz/quiz-runner";
import { ResultsView, type ReviewItem } from "@/components/shared/results-view";
import { saveActiveQuiz, useProgress, type ActiveQuiz } from "@/lib/storage";
import { iconFor, themeFor } from "@/lib/theme";
import { cn, pct } from "@/lib/utils";
import type { DifficultyCounts, DifficultyFilter, PublicQuestion, SubjectInfo } from "@/lib/types";

type Phase = "setup" | "loading" | "running" | "results";
interface Config { subjectId: string; topicId: string; difficulty: DifficultyFilter; count: number | "all"; timed: boolean }

const DIFFS: { key: DifficultyFilter; label: string }[] = [
  { key: "all", label: "All" }, { key: "easy", label: "Easy" }, { key: "medium", label: "Medium" }, { key: "hard", label: "Hard" },
];

function DifficultyBar({ c }: { c: DifficultyCounts }) {
  if (c.total === 0) return null;
  return (
    <div>
      <div className="flex h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="bg-success" style={{ width: `${pct(c.easy, c.total)}%` }} />
        <div className="bg-warning" style={{ width: `${pct(c.medium, c.total)}%` }} />
        <div className="bg-danger" style={{ width: `${pct(c.hard, c.total)}%` }} />
      </div>
      <p className="mt-1.5 text-[11px] text-muted-foreground">{c.easy} easy · {c.medium} medium · {c.hard} hard</p>
    </div>
  );
}

export function QuizView({ subjects, initialSubject, initialTopic, resume }: { subjects: SubjectInfo[]; initialSubject?: string; initialTopic?: string; resume: boolean }) {
  const progress = useProgress();
  const firstSubject = subjects.find((s) => s.slug === initialSubject) ?? subjects.find((s) => s.questionCount > 0) ?? subjects[0];
  const topicInit = firstSubject.topics.some((t) => t.id === initialTopic) ? (initialTopic as string) : "all";

  const [phase, setPhase] = useState<Phase>("setup");
  const [cfg, setCfg] = useState<Config>({ subjectId: firstSubject.id, topicId: topicInit, difficulty: "all", count: 10, timed: false });
  const [quiz, setQuiz] = useState<ActiveQuiz | null>(null);
  const [outcome, setOutcome] = useState<{ review: ReviewItem[]; duration: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const resumed = useRef(false);

  const subject = subjects.find((s) => s.id === cfg.subjectId) ?? firstSubject;
  const topic = subject.topics.find((t) => t.id === cfg.topicId) ?? null;
  const counts = topic ? topic.counts : subject.counts;
  const available = cfg.difficulty === "all" ? counts.total : counts[cfg.difficulty];
  const countOptions = useMemo(() => [5, 10, 15, 20, 30].filter((n) => n < available), [available]);
  const effectiveCount = cfg.count === "all" || cfg.count > available ? available : cfg.count;

  useEffect(() => {
    if (resume && !resumed.current && progress.activeQuiz) {
      resumed.current = true; setQuiz(progress.activeQuiz); setPhase("running");
    }
  }, [resume, progress.activeQuiz]);

  const start = useCallback(async (c: Config) => {
    const subj = subjects.find((s) => s.id === c.subjectId);
    if (!subj) return;
    const tp = subj.topics.find((t) => t.id === c.topicId) ?? null;
    const avail = (tp ? tp.counts : subj.counts)[c.difficulty === "all" ? "total" : c.difficulty];
    const n = c.count === "all" || c.count > avail ? avail : c.count;
    if (n < 1) return;
    setPhase("loading"); setError(null);
    try {
      const qs = new URLSearchParams({ difficulty: c.difficulty, count: String(n) });
      if (tp) qs.set("topicId", tp.id); else qs.set("subjectId", subj.id);
      const res = await fetch(`/api/quiz/questions?${qs}`);
      const data = (await res.json()) as { questions?: PublicQuestion[]; error?: string };
      if (!res.ok || !data.questions) throw new Error(data.error ?? "Failed to load questions");
      if (data.questions.length === 0) throw new Error("No questions match these filters.");
      const aq: ActiveQuiz = {
        subjectId: subj.id, subjectName: subj.name, topicId: tp?.id ?? null, topicName: tp?.name ?? null, difficulty: c.difficulty,
        timed: c.timed, questions: data.questions, selected: {}, results: {}, index: 0, elapsedSeconds: 0, startedAt: new Date().toISOString(),
      };
      saveActiveQuiz(aq);
      setQuiz(aq); setOutcome(null); setPhase("running");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong"); setPhase("setup");
    }
  }, [subjects]);

  const onFinished = useCallback((review: ReviewItem[], duration: number) => { setOutcome({ review, duration }); setPhase("results"); }, []);

  if (phase === "loading") return <div className="flex flex-col items-center gap-3 py-24 text-muted-foreground"><Loader2 className="h-8 w-8 animate-spin text-primary" />Preparing your questions…</div>;
  if (phase === "running" && quiz) return <QuizRunner key={quiz.startedAt} initial={quiz} onExit={() => setPhase("setup")} onFinished={onFinished} />;
  if (phase === "results" && outcome) {
    return <ResultsView heading="Quiz complete" subtitle={`${subject.name}${topic ? ` · ${topic.name}` : ""}`} review={outcome.review} durationSeconds={outcome.duration}
      onRetry={() => void start(cfg)} retryLabel="Try again"
      secondary={<Button variant="secondary" size="lg" onClick={() => setPhase("setup")}>Back to quizzes</Button>} />;
  }

  const active = progress.activeQuiz;
  const activeAnswered = active ? Object.keys(active.results).length : 0;

  return (
    <div className="animate-fade-up space-y-8">
      {active && (
        <Card className="flex flex-col gap-4 border-primary/30 bg-gradient-to-r from-primary/8 to-accent/8 p-5 sm:flex-row sm:items-center">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary"><PlayCircle className="h-6 w-6" /></span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Unfinished quiz · {active.subjectName}</p>
            <p className="truncate text-sm text-muted-foreground">{active.topicName ?? "All topics"} · {activeAnswered}/{active.questions.length} answered</p>
            <ProgressBar value={pct(activeAnswered, active.questions.length)} className="mt-2 h-1.5" />
          </div>
          <Button onClick={() => { setQuiz(active); setPhase("running"); }}>Resume<ArrowRight className="h-4 w-4" /></Button>
        </Card>
      )}

      <section>
        <SectionTitle title="1. Select a subject" />
        <div className="flex flex-wrap gap-3">
          {subjects.map((s) => {
            const t = themeFor(s.color); const Icon = iconFor(s.icon); const on = s.id === cfg.subjectId;
            return (
              <button key={s.id} onClick={() => setCfg({ ...cfg, subjectId: s.id, topicId: "all" })} aria-pressed={on}
                className={cn("flex cursor-pointer items-center gap-3 rounded-2xl border-2 bg-card px-4 py-3 text-left transition-all duration-200 hover:-translate-y-0.5",
                  on ? cn("shadow-lift", t.border, "ring-2", t.ring) : "border-border hover:border-primary/40")}>
                <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl", t.iconWrap)}><Icon className={cn("h-5 w-5", t.icon)} /></span>
                <span><span className="block text-sm font-semibold leading-tight">{s.name}</span><span className="text-xs text-muted-foreground">{s.questionCount} questions</span></span>
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <SectionTitle title="2. Choose a topic" />
        {subject.topics.length === 0 || subject.questionCount === 0 ? (
          <EmptyState title="No questions for this subject yet" text="Add questions to the database seed files and run npm run db:seed." />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[{ id: "all", name: "All topics", counts: subject.counts }, ...subject.topics].map((tp) => {
              const on = cfg.topicId === tp.id;
              const done = Object.values(progress.completed).filter((c) => c.subjectId === subject.id && (tp.id === "all" || c.topicId === tp.id)).length;
              const status = done === 0 ? "Not started" : done >= tp.counts.total ? "Completed" : `${done}/${tp.counts.total} done`;
              const th = themeFor(subject.color);
              return (
                <button key={tp.id} onClick={() => setCfg({ ...cfg, topicId: tp.id })} aria-pressed={on} disabled={tp.counts.total === 0}
                  className={cn("cursor-pointer rounded-2xl border-2 bg-card p-5 text-left transition-all duration-200 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50",
                    on ? cn("shadow-lift", th.border, "ring-2", th.ring) : "border-border hover:border-primary/40")}>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold leading-snug">{tp.name}</h3>
                    {on && <CheckCircle2 className={cn("h-5 w-5 shrink-0", th.icon)} />}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{tp.counts.total} questions</span><span>•</span>
                    <span className={cn(status === "Completed" && "font-semibold text-success")}>{status}</span>
                  </div>
                  <div className="mt-4"><DifficultyBar c={tp.counts} /></div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5">
          <h3 className="mb-3 font-semibold">3. Difficulty</h3>
          <div className="grid grid-cols-2 gap-2">
            {DIFFS.map((d) => {
              const n = d.key === "all" ? counts.total : counts[d.key];
              return (
                <button key={d.key} onClick={() => setCfg({ ...cfg, difficulty: d.key })} disabled={n === 0} aria-pressed={cfg.difficulty === d.key}
                  className={cn("cursor-pointer rounded-xl border-2 px-3 py-2.5 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-40",
                    cfg.difficulty === d.key ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/40")}>
                  {d.label} <span className="text-xs text-muted-foreground">({n})</span>
                </button>
              );
            })}
          </div>
        </Card>
        <Card className="p-5">
          <h3 className="mb-3 font-semibold">4. Number of questions</h3>
          <div className="flex flex-wrap gap-2">
            {[...countOptions, "all" as const].map((n) => {
              const on = (cfg.count === n) || (n === "all" && cfg.count !== "all" && !countOptions.includes(cfg.count as number));
              return (
                <button key={String(n)} onClick={() => setCfg({ ...cfg, count: n })} disabled={available === 0} aria-pressed={on}
                  className={cn("cursor-pointer rounded-xl border-2 px-4 py-2.5 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-40",
                    on ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/40")}>
                  {n === "all" ? `All (${available})` : n}
                </button>
              );
            })}
          </div>
        </Card>
        <Card className="p-5">
          <h3 className="mb-3 font-semibold">Timer</h3>
          <button onClick={() => setCfg({ ...cfg, timed: !cfg.timed })} role="switch" aria-checked={cfg.timed}
            className="flex w-full cursor-pointer items-center justify-between rounded-xl border-2 border-border px-4 py-3 text-left transition-colors hover:border-primary/40">
            <span className="flex items-center gap-3"><Timer className="h-5 w-5 text-muted-foreground" /><span><span className="block text-sm font-medium">Time limit</span><span className="text-xs text-muted-foreground">1 minute per question</span></span></span>
            <span className={cn("relative h-6 w-11 rounded-full transition-colors", cfg.timed ? "bg-primary" : "bg-muted")}><span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", cfg.timed ? "left-[22px]" : "left-0.5")} /></span>
          </button>
          <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><Clock className="h-3.5 w-3.5" />Your time is always tracked for study statistics.</p>
        </Card>
      </section>

      {error && <ErrorNote message={error} />}
      <div className="sticky bottom-4 z-10 flex flex-col items-center justify-between gap-3 rounded-2xl border border-border bg-card/95 p-4 shadow-lift backdrop-blur sm:flex-row">
        <p className="text-sm text-muted-foreground"><span className="font-semibold text-foreground">{effectiveCount} question{effectiveCount === 1 ? "" : "s"}</span> · {topic?.name ?? "All topics"} · {cfg.difficulty === "all" ? "All difficulties" : cfg.difficulty}{cfg.timed ? ` · ${effectiveCount} min limit` : ""}</p>
        <Button size="lg" className="w-full sm:w-auto" disabled={effectiveCount < 1} onClick={() => void start(cfg)}>Start quiz<ArrowRight className="h-4 w-4" /></Button>
      </div>
      <p className="text-center text-xs text-muted-foreground">Want a full simulation? Try <Link href="/exam" className="font-medium text-primary hover:underline">Exam Mode</Link>.</p>
    </div>
  );
}
