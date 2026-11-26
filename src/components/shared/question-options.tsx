import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PublicOption } from "@/lib/types";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

export function QuestionOptions({ options, selectedId, correctId, locked, onSelect }: {
  options: PublicOption[]; selectedId?: string | null; correctId?: string | null; locked?: boolean; onSelect: (id: string) => void;
}) {
  const revealed = !!correctId;
  return (
    <div role="radiogroup" className="flex flex-col gap-3">
      {options.map((o, i) => {
        const isSel = selectedId === o.id;
        const isCorrect = revealed && o.id === correctId;
        const isWrong = revealed && isSel && o.id !== correctId;
        return (
          <button key={o.id} role="radio" aria-checked={isSel} disabled={locked} onClick={() => onSelect(o.id)}
            className={cn("group flex w-full cursor-pointer items-center gap-4 rounded-xl border-2 px-4 py-3.5 text-left text-[15px] transition-all duration-200 disabled:cursor-default",
              !revealed && !isSel && "border-border bg-card hover:border-primary/50 hover:bg-primary/5",
              !revealed && isSel && "border-primary bg-primary/8 shadow-[0_0_0_4px_color-mix(in_srgb,var(--primary)_14%,transparent)]",
              isCorrect && "border-success bg-success/10",
              isWrong && "border-danger bg-danger/10",
              revealed && !isCorrect && !isWrong && "border-border bg-card opacity-60")}>
            <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold transition-colors",
              !revealed && !isSel && "bg-muted text-muted-foreground group-hover:bg-primary/15 group-hover:text-primary",
              !revealed && isSel && "bg-primary text-white", isCorrect && "bg-success text-white", isWrong && "bg-danger text-white",
              revealed && !isCorrect && !isWrong && "bg-muted text-muted-foreground")}>{LETTERS[i] ?? i + 1}</span>
            <span className="flex-1 leading-snug">{o.text}</span>
            {isCorrect && <Check className="h-5 w-5 shrink-0 text-success" aria-label="Correct answer" />}
            {isWrong && <X className="h-5 w-5 shrink-0 text-danger" aria-label="Your answer" />}
          </button>
        );
      })}
    </div>
  );
}
