import { cn } from "@/lib/utils";

/**
 * Shows a Python snippet separately from the question text. The block scrolls horizontally inside
 * itself, so long lines never widen the page. Code is rendered verbatim (never translated).
 */
export function CodeBlock({ code, className }: { code: string; className?: string }) {
  return (
    <figure className={cn("overflow-hidden rounded-xl border border-border bg-[#080c18]", className)}>
      <figcaption className="flex items-center justify-between border-b border-border bg-muted/60 px-4 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        <span>Python</span><span aria-hidden className="flex gap-1"><i className="h-2 w-2 rounded-full bg-[#3a4668]" /><i className="h-2 w-2 rounded-full bg-[#3a4668]" /><i className="h-2 w-2 rounded-full bg-[#3a4668]" /></span>
      </figcaption>
      <pre tabIndex={0} aria-label="Python kodi" className="max-w-full overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-[#d8e1ff] sm:text-sm">
        <code className="whitespace-pre [overflow-wrap:normal]">{code}</code>
      </pre>
    </figure>
  );
}
