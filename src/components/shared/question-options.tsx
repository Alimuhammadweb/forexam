import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PublicOption } from "@/lib/types";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

export function QuestionOptions({ options, selectedId, correctId, locked, onSelect }: {
  options: PublicOption[]; selectedId?: string | null; correctId?: string | null; locked?: boolean; onSelect: (id: string) => void;
}) {
  const revealed = !!correctId;
  return (
    <div role="radiogroup" aria-label="Javob variantlari" className="flex flex-col gap-3">
      {options.map((o, i) => {
        const isSel = selectedId === o.id;
        const isCorrect = revealed && o.id === correctId;
        const isWrong = revealed && isSel && o.id !== correctId;
        const multiline = o.text.includes("\n");
        return (
          <button key={o.id} role="radio" aria-checked={isSel} disabled={locked} onClick={() => onSelect(o.id)}
            className={cn("group flex w-full min-w-0 cursor-pointer items-start gap-4 rounded-xl border-2 px-4 py-3.5 text-left text-[15px] transition-all duration-200 disabled:cursor-default",
              !revealed && !isSel && "border-border bg-card hover:border-primary/60 hover:bg-primary/8",
              !revealed && isSel && "border-primary bg-primary/12 shadow-[0_0_0_4px_color-mix(in_srgb,var(--primary)_18%,transparent)]",
              isCorrect && "border-success bg-success/10",
              isWrong && "border-danger bg-danger/10",
              revealed && !isCorrect && !isWrong && "border-border bg-card opacity-60")}>
            <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold transition-colors",
              !revealed && !isSel && "bg-muted text-muted-foreground group-hover:bg-primary/20 group-hover:text-brand",
              !revealed && isSel && "bg-primary text-white", isCorrect && "bg-success text-[#06210f]", isWrong && "bg-danger-solid text-white",
              revealed && !isCorrect && !isWrong && "bg-muted text-muted-foreground")}>{LETTERS[i] ?? i + 1}</span>
            <span className={cn("min-w-0 flex-1 self-center whitespace-pre-wrap break-words leading-snug", multiline && "font-mono text-[13px] leading-relaxed")}>{o.text}</span>
            {isCorrect && <Check className="h-5 w-5 shrink-0 self-center text-success" aria-label="To‘g‘ri javob" />}
            {isWrong && <X className="h-5 w-5 shrink-0 self-center text-danger" aria-label="Sizning javobingiz" />}
          </button>
        );
      })}
    </div>
  );
}
