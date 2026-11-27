"use client";
import { useState } from "react";
import { CheckCircle2, Clock, Info, RotateCcw, SkipForward, Target, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, SectionTitle } from "@/components/ui/card";
import { ScoreRing } from "@/components/ui/progress";
import { CodeBlock } from "@/components/shared/code-block";
import { cn, formatDuration, pct } from "@/lib/utils";
import type { AnswerResult, PublicQuestion } from "@/lib/types";

export interface ReviewItem { question: PublicQuestion; result: AnswerResult }

function Stat({ icon: Icon, label, value, tone }: { icon: typeof Target; label: string; value: string; tone: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-card p-4">
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", tone)}><Icon className="h-5 w-5" /></span>
      <div className="min-w-0"><p className="truncate text-xs text-muted-foreground">{label}</p><p className="truncate text-lg font-bold leading-tight">{value}</p></div>
    </div>
  );
}

const optionText = (t: string | undefined) => t ?? "";

export function ResultsView({ heading, subtitle, review, durationSeconds, onRetry, retryLabel, secondary, passMark = 60 }: {
  heading: string; subtitle: string; review: ReviewItem[]; durationSeconds: number;
  onRetry: () => void; retryLabel: string; secondary?: React.ReactNode; passMark?: number;
}) {
  const total = review.length;
  const correct = review.filter((r) => r.result.isCorrect).length;
  const skipped = review.filter((r) => r.result.selectedOptionId === null).length;
  const incorrect = total - correct - skipped;
  const accuracy = pct(correct, total);
  const [filter, setFilter] = useState<"wrong" | "all">(incorrect + skipped > 0 ? "wrong" : "all");
  const shown = filter === "wrong" ? review.filter((r) => !r.result.isCorrect) : review;
  const passed = accuracy >= passMark;

  return (
    <div className="animate-fade-up space-y-6">
      <Card className="overflow-hidden">
        <div className="flex flex-col items-center gap-6 bg-gradient-to-br from-primary/12 via-transparent to-accent/12 p-6 text-center sm:flex-row sm:p-8 sm:text-left">
          <ScoreRing value={accuracy} size={140} stroke={12} sub="aniqlik" />
          <div className="min-w-0 flex-1">
            <p className={cn("text-sm font-semibold", passed ? "text-success" : "text-warning")}>{passed ? "Ajoyib natija!" : "Mashqni davom ettiring"}</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{heading}</h2>
            <p className="mt-1 text-muted-foreground">{subtitle}</p>
            <p className="mt-3 text-lg font-semibold">Natija: {correct} / {total}</p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto">
            <Button size="lg" onClick={onRetry}><RotateCcw className="h-4 w-4" />{retryLabel}</Button>
            {secondary}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat icon={CheckCircle2} label="To‘g‘ri" value={String(correct)} tone="bg-success/12 text-success" />
        <Stat icon={XCircle} label="Noto‘g‘ri" value={String(incorrect)} tone="bg-danger/12 text-danger" />
        <Stat icon={SkipForward} label="Javobsiz" value={String(skipped)} tone="bg-warning/12 text-warning" />
        <Stat icon={Target} label="Aniqlik" value={`${accuracy}%`} tone="bg-primary/15 text-brand" />
        <Stat icon={Clock} label="Sarflangan vaqt" value={formatDuration(durationSeconds)} tone="bg-accent/15 text-accent-text" />
      </div>

      <section>
        <SectionTitle title="Javoblarni ko‘rib chiqish" action={
          <div className="inline-flex rounded-xl border border-border bg-card p-1 text-sm">
            {([["wrong", `Noto‘g‘ri (${incorrect + skipped})`], ["all", `Hammasi (${total})`]] as const).map(([k, l]) => (
              <button key={k} onClick={() => setFilter(k)} aria-pressed={filter === k} className={cn("cursor-pointer rounded-lg px-3 py-1.5 font-medium transition-colors", filter === k ? "bg-primary text-white" : "text-muted-foreground hover:text-foreground")}>{l}</button>
            ))}
          </div>} />
        {shown.length === 0 ? (
          <Card className="p-8 text-center"><CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-success" /><p className="font-semibold">Mukammal — ko‘rib chiqadigan xato yo‘q!</p></Card>
        ) : (
          <div className="space-y-4">
            {shown.map(({ question, result }) => {
              const idx = review.findIndex((r) => r.question.id === question.id) + 1;
              const picked = question.options.find((o) => o.id === result.selectedOptionId);
              const right = question.options.find((o) => o.id === result.correctOptionId);
              return (
                <Card key={question.id} className="p-5">
                  <div className="flex items-start gap-3">
                    <span className={cn("mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold", result.isCorrect ? "bg-success/15 text-success" : "bg-danger/15 text-danger")}>{idx}</span>
                    <div className="min-w-0 flex-1">
                      <p className="whitespace-pre-line font-semibold leading-snug">{question.text}</p>
                      {question.code && <CodeBlock code={question.code} className="mt-3" />}
                      <div className="mt-3 space-y-2 text-sm">
                        <div className={cn("rounded-lg px-3 py-2", result.isCorrect ? "bg-success/10" : picked ? "bg-danger/10" : "bg-warning/10")}>
                          <span className="text-muted-foreground">Sizning javobingiz: </span><span className="whitespace-pre-wrap break-words font-medium">{picked ? optionText(picked.text) : "Javob berilmagan"}</span>
                        </div>
                        {!result.isCorrect && <div className="rounded-lg bg-success/10 px-3 py-2"><span className="text-muted-foreground">To‘g‘ri javob: </span><span className="whitespace-pre-wrap break-words font-medium">{optionText(right?.text)}</span></div>}
                        {result.explanation && <p className="rounded-lg bg-muted px-3 py-2 text-muted-foreground"><span className="font-medium text-foreground">Izoh: </span>{result.explanation}</p>}
                        {result.discrepancyNote && <p className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/8 px-3 py-2 text-muted-foreground"><Info className="mt-0.5 h-4 w-4 shrink-0 text-warning" /><span><span className="font-medium text-foreground">Eslatma: </span>{result.discrepancyNote}</span></p>}
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
