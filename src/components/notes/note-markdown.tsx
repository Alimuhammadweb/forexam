"use client";
import { isValidElement, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

/** Raw text of a code element's children (react-markdown passes a string or an array of strings). */
function textOf(node: ReactNode): string {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf((node.props as { children?: ReactNode }).children);
  return "";
}

function CodeFigure({ lang, code }: { lang: string; code: string }) {
  const isOutput = lang === "text" || lang === "";
  return (
    <figure className="my-4 overflow-hidden rounded-xl border border-border bg-[#080c18]">
      <figcaption className="flex items-center justify-between border-b border-border bg-muted/60 px-4 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        <span>{isOutput ? "Natija" : lang === "python" ? "Python" : lang}</span>
      </figcaption>
      <pre tabIndex={0} aria-label={isOutput ? "Natija" : "Kod"} className="max-w-full overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-[#d8e1ff] sm:text-sm">
        <code className="whitespace-pre [overflow-wrap:normal]">{code}</code>
      </pre>
    </figure>
  );
}

const components: Components = {
  h1: ({ children }) => <h3 className="mt-6 text-xl font-bold text-foreground">{children}</h3>,
  h2: ({ children }) => <h4 className="mt-5 text-lg font-semibold text-foreground">{children}</h4>,
  h3: ({ children }) => <h5 className="mt-4 text-base font-semibold text-foreground">{children}</h5>,
  h4: ({ children }) => <h5 className="mt-4 text-base font-semibold text-foreground">{children}</h5>,
  p: ({ children }) => <p className="my-3 break-words">{children}</p>,
  ul: ({ children }) => <ul className="my-3 list-disc space-y-1.5 pl-6 marker:text-brand">{children}</ul>,
  ol: ({ children }) => <ol className="my-3 list-decimal space-y-1.5 pl-6 marker:text-brand">{children}</ol>,
  li: ({ children }) => <li className="break-words pl-1">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
  em: ({ children }) => <em className="text-[#a9b4d4]">{children}</em>,
  hr: () => <hr className="my-5 border-border" />,
  blockquote: ({ children }) => <blockquote className="my-4 border-l-2 border-brand/60 bg-muted/40 py-1 pl-4 text-[#b8c2de]">{children}</blockquote>,
  a: ({ href, children }) => (/^https?:\/\//i.test(href ?? "") ? <a href={href} target="_blank" rel="noopener noreferrer" className="text-brand underline underline-offset-2 hover:text-foreground">{children}</a> : <span>{children}</span>),
  table: ({ children }) => <div className="my-4 max-w-full overflow-x-auto rounded-xl border border-border"><table className="w-full min-w-[32rem] border-collapse text-left text-sm">{children}</table></div>,
  thead: ({ children }) => <thead className="bg-muted/70 text-foreground">{children}</thead>,
  th: ({ children }) => <th className="border-b border-border px-3 py-2 align-top font-semibold">{children}</th>,
  td: ({ children }) => <td className="border-t border-border/70 px-3 py-2 align-top">{children}</td>,
  pre: ({ children }) => <>{children}</>,
  code: ({ className, children }) => {
    const lang = /language-([\w-]+)/.exec(className ?? "")?.[1];
    const raw = textOf(children);
    if (lang !== undefined || raw.includes("\n")) return <CodeFigure lang={lang ?? "text"} code={raw.replace(/\n$/, "")} />;
    return <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-[#d8e1ff]">{children}</code>;
  },
};

/** Markdown for notes: GFM tables/lists/code. Raw HTML is never rendered. */
export function NoteMarkdown({ content, className }: { content: string; className?: string }) {
  return (
    <div className={cn("text-[15px] leading-relaxed text-[#cfd7f0] [&>*:first-child]:mt-0", className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={components}>{content}</ReactMarkdown>
    </div>
  );
}

/** Inline-only Markdown (flags, short texts). */
export function InlineMarkdown({ text }: { text: string }) {
  return <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml allowedElements={["p", "code", "em", "strong"]} unwrapDisallowed components={{ p: ({ children }) => <>{children}</>, code: ({ children }) => <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-[#d8e1ff]">{children}</code> }}>{text}</ReactMarkdown>;
}
