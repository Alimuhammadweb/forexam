"use client";
import { useCallback, useMemo, useState } from "react";
import { AlertCircle, ArrowRight, ClipboardCheck, Clock, EyeOff, HelpCircle, Loader2, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, SectionTitle } from "@/components/ui/card";
import { EmptyState, ErrorNote } from "@/components/ui/states";
import { ExamRunner, type ExamSession } from "@/components/exam/exam-runner";
import { ResultsView, type ReviewItem } from "@/components/shared/results-view";
import { iconFor, themeFor } from "@/lib/theme";
import { cn } from "@/lib/utils";
import type { PublicQuestion, SubjectInfo } from "@/lib/types";

type Phase = "setup" | "loading" | "running" | "results";
interface Cfg { subjectId: string; examId: string; count: number | "all"; minutes: number }

export function ExamView({ subjects, initialSubject }: { subjects: SubjectInfo[]; initialSubject?: string }) {
  const withExams = subjects.filter((s) => s.exams.some((e) => e.questionCount > 0));
  const first = subjects.find((s) => s.slug === initialSubject && s.exams.length) ?? withExams[0] ?? subjects[0];
  const [cfg, setCfg] = useState<Cfg>({ subjectId: first.id, examId: first.exams[0]?.id ?? "", count: "all", minutes: first.exams[0]?.durationMinutes ?? 30 });
  const [phase, setPhase] = useState<Phase>("setup");
  const [session, setSession] = useState<ExamSession | null>(null);
  const [outcome, setOutcome] = useState<{ review: ReviewItem[]; duration: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const subject = subjects.find((s) => s.id === cfg.subjectId) ?? first;
  const exam = subject.exams.find((e) => e.id === cfg.examId) ?? null;
  const total = exam?.questionCount ?? 0;
  const countOptions = useMemo(() => [5, 10, 20, 30, 50].filter((n) => n < total), [total]);
  const effective = cfg.count === "all" || cfg.count > total ? total : cfg.count;
  const minuteOptions = useMemo(() => [...new Set([exam?.durationMinutes ?? 30, 10, 15, 30, 45, 60, 90])].sort((a, b) => a - b), [exam]);

  const pickSubject = (s: SubjectInfo) => {
    const e = s.exams[0];
    setCfg({ subjectId: s.id, examId: e?.id ?? "", count: "all", minutes: e?.durationMinutes ?? 30 });
  };

  const start = useCallback(async (c: Cfg) => {
    const subj = subjects.find((s) => s.id === c.subjectId);
    const ex = subj?.exams.find((e) => e.id === c.examId);
    if (!subj || !ex) return;
    setPhase("loading"); setError(null);
    try {
      const qs = c.count === "all" ? "" : `?count=${c.count}`;
      const res = await fetch(`/api/exams/${encodeURIComponent(ex.id)}/questions${qs}`);
      const data = (await res.json()) as { exam?: { title: string }; questions?: PublicQuestion[]; error?: string };
      if (!res.ok || !data.questions) throw new Error(data.error ?? "Imtihonni yuklab bo‘lmadi");
      if (data.questions.length === 0) throw new Error("Bu imtihonda hali savollar yo‘q.");
      setSession({ examId: ex.id, title: ex.title, subjectId: subj.id, subjectName: subj.name, questions: data.questions, durationSeconds: c.minutes * 60 });
      setPhase("running");
    } catch (e) { setError(e instanceof Error ? e.message : "Nimadir xato ketdi"); setPhase("setup"); }
  }, [subjects]);

  const onSubmitted = useCallback((review: ReviewItem[], duration: number) => { setOutcome({ review, duration }); setPhase("results"); }, []);

  if (phase === "loading") return <div className="flex flex-col items-center gap-3 py-24 text-muted-foreground"><Loader2 className="h-8 w-8 animate-spin text-brand" />Imtihon tayyorlanmoqda…</div>;
  if (phase === "running" && session) return <ExamRunner key={session.questions[0].id + session.durationSeconds} session={session} onSubmitted={onSubmitted} />;
  if (phase === "results" && outcome && session) {
    return <ResultsView heading="Imtihon yakunlandi" subtitle={`${session.subjectName} · ${session.title}`} review={outcome.review} durationSeconds={outcome.duration}
      onRetry={() => void start(cfg)} retryLabel="Imtihonni qayta topshirish" secondary={<Button variant="secondary" size="lg" onClick={() => setPhase("setup")}>Imtihon rejimiga qaytish</Button>} />;
  }

  return (
    <div className="animate-fade-up space-y-8">
      <Card className="relative overflow-hidden border-[#26346b] bg-gradient-to-br from-[#0d1530] via-[#13226a] to-[#2d1b6b] p-6 text-foreground sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-accent/30 blur-3xl" />
        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div><h2 className="text-2xl font-bold tracking-tight sm:text-3xl">To‘liq imtihonni haqiqiy sharoitda topshiring</h2><p className="mt-1 text-[#c3cdf5]">Fan va vaqtni tanlang, so‘ng hech qanday yordamsiz javob bering.</p></div>
          <ul className="space-y-2 text-sm">
            {[[Timer, "Teskari sanovchi taymer, vaqt tugaganda avtomatik yakunlanadi"], [EyeOff, "Yakunlamaguningizcha javob va izohlar ko‘rsatilmaydi"], [ClipboardCheck, "Savollarni belgilab, yakunlashdan oldin qayta ko‘rib chiqing"]].map(([Icon, text], i) => {
              const I = Icon as typeof Timer;
              return <li key={i} className="flex items-center gap-2"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/12"><I className="h-3.5 w-3.5" /></span>{text as string}</li>;
            })}
          </ul>
        </div>
      </Card>

      <section>
        <SectionTitle title="1. Fanni tanlang" />
        <div className="flex flex-wrap gap-3">
          {subjects.map((s) => {
            const t = themeFor(s.color); const Icon = iconFor(s.icon); const on = s.id === cfg.subjectId;
            return (
              <button key={s.id} onClick={() => pickSubject(s)} aria-pressed={on}
                className={cn("flex cursor-pointer items-center gap-3 rounded-2xl border-2 bg-card px-4 py-3 text-left transition-all duration-200 hover:-translate-y-0.5", on ? cn("shadow-lift", t.border, "ring-2", t.ring) : "border-border hover:border-primary/40")}>
                <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl", t.iconWrap)}><Icon className={cn("h-5 w-5", t.icon)} /></span>
                <span><span className="block text-sm font-semibold leading-tight">{s.name}</span><span className="text-xs text-muted-foreground">{s.exams.length} ta imtihon</span></span>
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <SectionTitle title="2. Imtihonni tanlang" />
        {subject.exams.length === 0 ? <EmptyState icon={HelpCircle} title="Bu fan uchun imtihon mavjud emas" text="Imtihonlar ma’lumotlar bazasida belgilanadi. Fan ma’lumotlariga imtihon qo‘shing." /> : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {subject.exams.map((e) => {
              const on = e.id === cfg.examId;
              return (
                <button key={e.id} disabled={e.questionCount === 0} onClick={() => setCfg({ ...cfg, examId: e.id, count: "all", minutes: e.durationMinutes })} aria-pressed={on}
                  className={cn("cursor-pointer rounded-2xl border-2 bg-card p-5 text-left transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50", on ? "border-primary shadow-lift ring-2 ring-primary/30" : "border-border hover:border-primary/40")}>
                  <h3 className="font-semibold">{e.title}</h3>
                  {e.description && <p className="mt-1 text-sm text-muted-foreground">{e.description}</p>}
                  <p className="mt-3 flex items-center gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-1"><HelpCircle className="h-3.5 w-3.5" />{e.questionCount} ta savol</span><span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{e.durationMinutes} daqiqa</span></p>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {exam && total > 0 && (
        <section className="grid gap-6 md:grid-cols-2">
          <Card className="p-5">
            <h3 className="mb-3 font-semibold">3. Savollar soni</h3>
            <div className="flex flex-wrap gap-2">
              {[...countOptions, "all" as const].map((n) => {
                const on = n === "all" ? effective === total : cfg.count === n;
                return <button key={String(n)} onClick={() => setCfg({ ...cfg, count: n })} aria-pressed={on} className={cn("cursor-pointer rounded-xl border-2 px-4 py-2.5 text-sm font-medium transition-all", on ? "border-primary bg-primary/12 text-brand" : "border-border hover:border-primary/40")}>{n === "all" ? `Hammasi (${total})` : n}</button>;
              })}
            </div>
          </Card>
          <Card className="p-5">
            <h3 className="mb-3 font-semibold">4. Davomiyligi</h3>
            <div className="flex flex-wrap gap-2">
              {minuteOptions.map((m) => (
                <button key={m} onClick={() => setCfg({ ...cfg, minutes: m })} aria-pressed={cfg.minutes === m} className={cn("cursor-pointer rounded-xl border-2 px-4 py-2.5 text-sm font-medium transition-all", cfg.minutes === m ? "border-primary bg-primary/12 text-brand" : "border-border hover:border-primary/40")}>
                  {m} daqiqa{m === exam.durationMinutes && <span className="ml-1 text-[11px] text-muted-foreground">(standart)</span>}
                </button>
              ))}
            </div>
          </Card>
        </section>
      )}

      {error && <ErrorNote message={error} />}
      {exam && total > 0 && (
        <div className="sticky bottom-4 z-10 flex flex-col items-center justify-between gap-3 rounded-2xl border border-border bg-card/95 p-4 shadow-lift backdrop-blur sm:flex-row">
          <p className="flex items-start gap-2 text-sm text-muted-foreground"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" /><span><b className="text-foreground">{effective} ta savol · {cfg.minutes} daqiqa.</b> Vaqt tugaganda imtihon avtomatik yakunlanadi.</span></p>
          <Button size="lg" className="w-full sm:w-auto" onClick={() => void start(cfg)}>Imtihonni boshlash<ArrowRight className="h-4 w-4" /></Button>
        </div>
      )}
    </div>
  );
}
