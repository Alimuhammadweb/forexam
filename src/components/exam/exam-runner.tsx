"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Bookmark, BookmarkCheck, Loader2, Send, ShieldAlert, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorNote } from "@/components/ui/states";
import { QuestionOptions } from "@/components/shared/question-options";
import { QuestionBadges, QuestionBody } from "@/components/shared/question-body";
import type { ReviewItem } from "@/components/shared/results-view";
import { newId, recordAttempt, type Attempt } from "@/lib/storage";
import { cn, formatClock } from "@/lib/utils";
import type { AnswerResult, PublicQuestion } from "@/lib/types";

export interface ExamSession {
  examId: string; title: string; subjectId: string; subjectName: string; questions: PublicQuestion[]; durationSeconds: number;
}

export function ExamRunner({ session, onSubmitted }: { session: ExamSession; onSubmitted: (review: ReviewItem[], duration: number) => void }) {
  const { questions, durationSeconds } = session;
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [remaining, setRemaining] = useState(durationSeconds);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const deadline = useRef(Date.now() + durationSeconds * 1000);
  const submitting = useRef(false);
  const latest = useRef({ answers, flagged });
  useEffect(() => { latest.current = { answers, flagged }; }, [answers, flagged]);

  const q = questions[index];
  const answered = Object.keys(answers).length;
  const flaggedCount = Object.values(flagged).filter(Boolean).length;

  const submit = useCallback(async () => {
    if (submitting.current) return;
    submitting.current = true; setBusy(true); setError(null); setConfirm(false);
    try {
      const payload = questions.map((x) => ({ questionId: x.id, optionId: latest.current.answers[x.id] ?? null }));
      const res = await fetch(`/api/exams/${encodeURIComponent(session.examId)}/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers: payload }) });
      const data = (await res.json()) as { results?: AnswerResult[]; error?: string };
      if (!res.ok || !data.results) throw new Error(data.error ?? "Yuborishda xatolik");
      const byId = new Map(data.results.map((r) => [r.questionId, r]));
      const review: ReviewItem[] = questions.filter((x) => byId.has(x.id)).map((x) => ({ question: x, result: byId.get(x.id) as AnswerResult }));
      const duration = Math.min(durationSeconds, Math.max(1, Math.round(durationSeconds - Math.max(0, (deadline.current - Date.now()) / 1000))));
      const correct = review.filter((r) => r.result.isCorrect).length;
      const skipped = review.filter((r) => r.result.selectedOptionId === null).length;
      const attempt: Attempt = {
        id: newId(), kind: "exam", subjectId: session.subjectId, subjectName: session.subjectName, topicId: null, topicName: null, title: session.title,
        difficulty: null, total: review.length, correct, incorrect: review.length - correct - skipped, skipped, durationSeconds: duration, finishedAt: new Date().toISOString(),
        items: review.map((r) => ({ questionId: r.question.id, topicId: r.question.topicId, topicName: r.question.topicName, correct: r.result.selectedOptionId === null ? null : r.result.isCorrect })),
      };
      recordAttempt(attempt);
      onSubmitted(review, duration);
    } catch (e) {
      submitting.current = false; setBusy(false);
      setError(e instanceof Error ? e.message : "Yuborib bo‘lmadi. Internet aloqasini tekshirib, qayta urinib ko‘ring.");
    }
  }, [questions, session, durationSeconds, onSubmitted]);

  useEffect(() => {
    const id = setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) { clearInterval(id); void submit(); }
    }, 1000);
    return () => clearInterval(id);
  }, [submit]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (!submitting.current) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const urgent = remaining <= 60;

  return (
    <div className="animate-fade-up space-y-4">
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-border bg-gradient-to-r from-[#0e1630] to-[#17286b] p-4 text-foreground shadow-lift sm:px-6">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-brand"><ShieldAlert className="h-3.5 w-3.5" />Imtihon davom etmoqda</p>
          <p className="truncate text-lg font-bold">{session.subjectName}</p>
          <p className="truncate text-sm text-muted-foreground">{session.title}</p>
        </div>
        <div className={cn("flex items-center gap-2 rounded-xl px-4 py-2.5 font-mono text-2xl font-bold tabular-nums", urgent ? "animate-pulse bg-danger-solid text-white" : "bg-white/10")} role="timer" aria-label="Qolgan vaqt">
          <Timer className="h-5 w-5" />{formatClock(remaining)}
        </div>
        <Button onClick={() => setConfirm(true)} disabled={busy} >{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Imtihonni yakunlash</Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          <Card className="p-5 sm:p-8">
            <div className="mb-4 flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-muted-foreground">{index + 1}-savol, jami {questions.length} ta</p>
              <button onClick={() => setFlagged((f) => ({ ...f, [q.id]: !f[q.id] }))} aria-pressed={!!flagged[q.id]}
                className={cn("flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors", flagged[q.id] ? "border-warning bg-warning/12 text-warning" : "border-border text-muted-foreground hover:border-[#34416a] hover:text-foreground")}>
                {flagged[q.id] ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}{flagged[q.id] ? "Qayta ko‘rish uchun belgilangan" : "Qayta ko‘rish uchun belgilash"}
              </button>
            </div>
            <QuestionBadges question={q} showDifficulty={false} />
            <QuestionBody question={q} />
            <div className="mt-6"><QuestionOptions options={q.options} selectedId={answers[q.id]} locked={busy} onSelect={(id) => setAnswers((a) => ({ ...a, [q.id]: id }))} /></div>
            {answers[q.id] && <button onClick={() => setAnswers((a) => { const n = { ...a }; delete n[q.id]; return n; })} className="mt-4 cursor-pointer text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">Javobimni tozalash</button>}
            {error && <div className="mt-4"><ErrorNote message={error} /></div>}
          </Card>
          <div className="flex items-center justify-between">
            <Button variant="secondary" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}><ArrowLeft className="h-4 w-4" />Oldingi</Button>
            {index < questions.length - 1
              ? <Button onClick={() => setIndex((i) => i + 1)}>Keyingi<ArrowRight className="h-4 w-4" /></Button>
              : <Button onClick={() => setConfirm(true)} disabled={busy}><Send className="h-4 w-4" />Imtihonni yakunlash</Button>}
          </div>
        </div>

        <Card className="h-fit p-5 lg:sticky lg:top-24">
          <div className="mb-3 flex items-center justify-between"><h3 className="font-semibold">Savollar ro‘yxati</h3><span className="text-xs text-muted-foreground">{answered}/{questions.length} javob berilgan</span></div>
          <div className="grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-5">
            {questions.map((x, i) => (
              <button key={x.id} onClick={() => setIndex(i)} aria-label={`${i + 1}-savolga o‘tish${answers[x.id] ? ", javob berilgan" : ""}${flagged[x.id] ? ", belgilangan" : ""}`} aria-current={i === index}
                className={cn("relative flex h-10 cursor-pointer items-center justify-center rounded-lg border-2 text-sm font-semibold transition-all hover:-translate-y-0.5",
                  answers[x.id] ? "border-primary bg-primary text-white" : "border-border bg-muted text-muted-foreground hover:border-[#34416a]",
                  flagged[x.id] && "border-warning", i === index && "ring-2 ring-primary/50 ring-offset-2 ring-offset-card")}>
                {i + 1}{flagged[x.id] && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-warning" />}
              </button>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-primary" />Javob berilgan</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-border bg-muted" />Javobsiz</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-warning" />Belgilangan</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded ring-2 ring-primary/50" />Joriy</span>
          </div>
        </Card>
      </div>

      <ConfirmDialog open={confirm} title="Imtihonni yakunlaysizmi?" confirmLabel="Yakunlash" cancelLabel="Imtihonga qaytish" onConfirm={() => void submit()} onCancel={() => setConfirm(false)}>
        <ul className="space-y-1">
          <li>Javob berilgan: <b className="text-foreground">{answered}</b> / {questions.length}</li>
          <li className={cn(questions.length - answered > 0 && "text-warning")}>Javobsiz: <b>{questions.length - answered}</b></li>
          <li>Qayta ko‘rish uchun belgilangan: <b className="text-foreground">{flaggedCount}</b></li>
        </ul>
        <p className="mt-3">Yakunlangandan so‘ng javoblarni o‘zgartirib bo‘lmaydi.</p>
      </ConfirmDialog>
    </div>
  );
}
