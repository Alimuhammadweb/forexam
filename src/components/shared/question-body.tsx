import { CodeBlock } from "@/components/shared/code-block";
import { cn } from "@/lib/utils";
import { DIFFICULTY_LABEL, SOURCE_LEVEL_LABEL } from "@/lib/uz";
import type { PublicQuestion } from "@/lib/types";

const DIFF_STYLE = { easy: "bg-success/12 text-success", medium: "bg-warning/12 text-warning", hard: "bg-danger/12 text-danger" } as const;

/** Difficulty + topic chips. A question whose original level is "expert" keeps that label visible. */
export function QuestionBadges({ question, showDifficulty = true }: { question: PublicQuestion; showDifficulty?: boolean }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {showDifficulty && <span className={cn("rounded-full px-3 py-1 text-xs font-semibold", DIFF_STYLE[question.difficulty])}>{DIFFICULTY_LABEL[question.difficulty]}</span>}
      {showDifficulty && question.sourceLevel === "expert" && <span className="rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent-text">{SOURCE_LEVEL_LABEL.expert}</span>}
      <span className="max-w-full rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">{question.topicName}</span>
    </div>
  );
}

/** Question text (original wording, line breaks kept) followed by the optional code block. */
export function QuestionBody({ question, headingClassName }: { question: Pick<PublicQuestion, "text" | "code">; headingClassName?: string }) {
  return (
    <>
      <h2 className={cn("whitespace-pre-line text-xl font-semibold leading-snug tracking-tight sm:text-2xl", headingClassName)}>{question.text}</h2>
      {question.code && <CodeBlock code={question.code} className="mt-4" />}
    </>
  );
}
