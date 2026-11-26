"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Flag, Loader2, Timer, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorNote } from "@/components/ui/states";
import { QuestionOptions } from "@/components/shared/question-options";
import type { ReviewItem } from "@/components/shared/results-view";
import { newId, recordAttempt, saveActiveQuiz, type ActiveQuiz, type Attempt } from "@/lib/storage";
import { cn, formatClock } from "@/lib/utils";
import type { AnswerResult } from "@/lib/types";

const DIFF_STYLE = { easy: "bg-success/12 text-success", medium: "bg-warning/12 text-warning", hard: "bg-danger/12 text-danger" } as const;

async function checkOnServer(answers: { questionId: string; optionId: string | null }[]): Promise<AnswerResult[]> {
  const res = await fetch("/api/quiz/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers }) });
  const data = (await res.json()) as { results?: AnswerResult[]; error?: string };
  if (!res.ok || !data.results) throw new Error(data.error ?? "Could not validate answers");
  return data.results;
}

export function QuizRunner({ initial, onExit, onFinished }: {
  initial: ActiveQuiz; onExit: () => void; onFinished: (review: ReviewItem[], durationSeconds: number) => void;
}) {
  const [q, setQ] = useState<ActiveQuiz>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const finishing = useRef(false);
  const elapsedRef = useRef(initial.elapsedSeconds);
  const [elapsed, setElapsed] = useState(initial.elapsedSeconds);

  const question = q.questions[q.index];
  const result = q.results[question.id];
  const selectedId = result?.selectedOptionId ?? q.selected[question.id] ?? null;
  const answeredCount = Object.keys(q.results).length;
  const limit = q.questions.length * 60;
  const isLast = q.index === q.questions.length - 1;

  // persist everything except the ticking timer on each change
  useEffect(() => { if (!finishing.current) saveActiveQuiz({ ...q, elapsedSeconds: elapsedRef.current }); }, [q]);

  useEffect(() => {
    const id = setInterval(() => {
      if (finishing.current) return;
      elapsedRef.current += 1;
      setElapsed(elapsedRef.current);
      if (elapsedRef.current % 5 === 0) saveActiveQuiz({ ...qRef.current, elapsedSeconds: elapsedRef.current });
    }, 1000);
    return () => clearInterval(id);
  }, []);
  const qRef = useRef(q);
  useEffect(() => { qRef.current = q; }, [q]);

  const finish = useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true;
    setBusy(true); setError(null); setConfirmFinish(false);
    const cur = qRef.current;
    try {
      const pending = cur.questions.filter((x) => !cur.results[x.id]).map((x) => ({ questionId: x.id, optionId: cur.selected[x.id] ?? null }));
      const fresh = pending.length ? await checkOnServer(pending) : [];
      const all: Record<string, AnswerResult> = { ...cur.results };
      for (const r of fresh) all[r.questionId] = r;
      const review: ReviewItem[] = cur.questions.filter((x) => all[x.id]).map((x) => ({ question: x, result: all[x.id] }));
      const duration = elapsedRef.current;
      const correct = review.filter((r) => r.result.isCorrect).length;
      const skipped = review.filter((r) => r.result.selectedOptionId === null).length;
      const attempt: Attempt = {
        id: newId(), kind: "quiz", subjectId: cur.subjectId, subjectName: cur.subjectName, topicId: cur.topicId, topicName: cur.topicName,
        title: cur.topicName ?? cur.subjectName, difficulty: cur.difficulty, total: review.length, correct, incorrect: review.length - correct - skipped, skipped,
        durationSeconds: duration, finishedAt: new Date().toISOString(),
        items: review.map((r) => ({ questionId: r.question.id, topicId: r.question.topicId, topicName: r.question.topicName, correct: r.result.selectedOptionId === null ? null : r.result.isCorrect })),
      };
      recordAttempt(attempt);
      onFinished(review, duration);
    } catch (e) {
      finishing.current = false;
      setBusy(false);
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
  }, [onFinished]);

  useEffect(() => { if (q.timed && elapsed >= limit) void finish(); }, [q.timed, elapsed, limit, finish]);

  const select = (id: string) => { if (!result) setQ((p) => ({ ...p, selected: { ...p.selected, [question.id]: id } })); };

  const check = async () => {
    if (!selectedId || busy) return;
    setBusy(true); setError(null);
    try {
      const [r] = await checkOnServer([{ questionId: question.id, optionId: selectedId }]);
      setQ((p) => ({ ...p, results: { ...p.results, [question.id]: r } }));
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong"); }
    finally { setBusy(false); }
  };

  const go = (i: number) => { setError(null); setQ((p) => ({ ...p, index: Math.min(Math.max(i, 0), p.questions.length - 1) })); };
  const unanswered = q.questions.length - answeredCount;
  const requestFinish = () => (unanswered > 0 ? setConfirmFinish(true) : void finish());

  return (
    <div className="animate-fade-up mx-auto max-w-3xl space-y-4">
      <Card className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
        <Button variant="ghost" size="icon" onClick={onExit} aria-label="Save and exit"><ArrowLeft className="h-5 w-5" /></Button>
        <div className="min-w-[8rem] flex-1">
          <div className="mb-1.5 flex items-center justify-between text-sm"><span className="font-semibold">Question {q.index + 1} of {q.questions.length}</span><span className="text-muted-foreground">{answeredCount} answered</span></div>
          <ProgressBar value={((q.index + 1) / q.questions.length) * 100} label="Quiz progress" />
        </div>
        <div className={cn("flex items-center gap-2 rounded-xl bg-muted px-3 py-2 text-sm font-semibold tabular-nums", q.timed && limit - elapsed <= 30 && "bg-danger/12 text-danger")}>
          <Timer className="h-4 w-4" />{q.timed ? formatClock(limit - elapsed) : formatClock(elapsed)}
          {q.timed && <span className="text-xs font-normal text-muted-foreground">left</span>}
        </div>
      </Card>

      <Card className="p-5 sm:p-8">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className={cn("rounded-full px-3 py-1 text-xs font-semibold capitalize", DIFF_STYLE[question.difficulty])}>{question.difficulty}</span>
          <span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">{question.topicName}</span>
        </div>
        <h2 className="text-xl font-semibold leading-snug tracking-tight sm:text-2xl">{question.text}</h2>
        <div className="mt-6">
          <QuestionOptions options={question.options} selectedId={selectedId} correctId={result?.correctOptionId} locked={!!result || busy} onSelect={select} />
        </div>

        {result && (
          <div className={cn("animate-pop mt-6 rounded-2xl border p-5", result.isCorrect ? "border-success/40 bg-success/8" : "border-danger/40 bg-danger/8")} aria-live="polite">
            <div className="flex items-center gap-3">
              {result.isCorrect ? <CheckCircle2 className="h-7 w-7 text-success" /> : <XCircle className="h-7 w-7 text-danger" />}
              <p className={cn("text-xl font-bold", result.isCorrect ? "text-success" : "text-danger")}>{result.isCorrect ? "Correct!" : "Not quite"}</p>
            </div>
            {result.explanation && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{result.explanation}</p>}
          </div>
        )}
        {error && <div className="mt-4"><ErrorNote message={error} /></div>}
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="secondary" onClick={() => go(q.index - 1)} disabled={q.index === 0 || busy}><ArrowLeft className="h-4 w-4" />Previous</Button>
        <Button variant="ghost" onClick={requestFinish} disabled={busy}><Flag className="h-4 w-4" />Finish quiz</Button>
        {!result ? (
          <Button onClick={check} disabled={!selectedId || busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}Check answer</Button>
        ) : isLast ? (
          <Button onClick={requestFinish} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Flag className="h-4 w-4" />}Finish quiz</Button>
        ) : (
          <Button onClick={() => go(q.index + 1)}>Next<ArrowRight className="h-4 w-4" /></Button>
        )}
      </div>
      {!isLast && result && <p className="text-center text-xs text-muted-foreground">You can also use Previous/Next to move around freely.</p>}
      {!result && !isLast && <div className="flex justify-end"><button onClick={() => go(q.index + 1)} className="cursor-pointer text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">Skip for now</button></div>}

      <ConfirmDialog open={confirmFinish} title="Finish this quiz?" confirmLabel="Finish quiz" cancelLabel="Keep going" onConfirm={() => void finish()} onCancel={() => setConfirmFinish(false)}>
        You still have {unanswered} unchecked question{unanswered === 1 ? "" : "s"}. Selected answers will be graded; questions without an answer count as unanswered.
      </ConfirmDialog>
    </div>
  );
}
