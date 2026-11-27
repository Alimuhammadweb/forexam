import { Fragment } from "react";

/**
 * Safe, minimal formatting for notes (no HTML is ever injected):
 *   "# " / "## " headings, "- " or "* " bullets, "1. " numbered items, **bold**, `code`.
 */
function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith("**") && p.endsWith("**") && p.length > 4) return <strong key={i} className="font-semibold text-foreground">{p.slice(2, -2)}</strong>;
        if (p.startsWith("`") && p.endsWith("`") && p.length > 2) return <code key={i} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-[#d8e1ff]">{p.slice(1, -1)}</code>;
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </>
  );
}

type Block = { kind: "h1" | "h2" | "p"; lines: string[] } | { kind: "ul" | "ol"; items: string[] };

function parse(content: string): Block[] {
  const blocks: Block[] = [];
  for (const line of content.replace(/\r\n?/g, "\n").split("\n")) {
    const last = blocks[blocks.length - 1];
    let m: RegExpMatchArray | null;
    if (!line.trim()) { blocks.push({ kind: "p", lines: [] }); continue; }
    if ((m = line.match(/^##\s+(.*)$/))) blocks.push({ kind: "h2", lines: [m[1]] });
    else if ((m = line.match(/^#\s+(.*)$/))) blocks.push({ kind: "h1", lines: [m[1]] });
    else if ((m = line.match(/^\s*[-*]\s+(.*)$/))) { if (last?.kind === "ul") last.items.push(m[1]); else blocks.push({ kind: "ul", items: [m[1]] }); }
    else if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) { if (last?.kind === "ol") last.items.push(m[1]); else blocks.push({ kind: "ol", items: [m[1]] }); }
    else if (last?.kind === "p") last.lines.push(line);
    else blocks.push({ kind: "p", lines: [line] });
  }
  return blocks.filter((b) => !(b.kind === "p" && b.lines.length === 0));
}

export function NoteContent({ content }: { content: string }) {
  const blocks = parse(content);
  return (
    <div className="space-y-3 text-[15px] leading-relaxed text-[#cfd7f0]">
      {blocks.map((b, i) => {
        if (b.kind === "h1") return <h3 key={i} className="pt-1 text-xl font-bold text-foreground">{<Inline text={b.lines[0]} />}</h3>;
        if (b.kind === "h2") return <h4 key={i} className="pt-1 text-lg font-semibold text-foreground">{<Inline text={b.lines[0]} />}</h4>;
        if (b.kind === "ul") return <ul key={i} className="list-disc space-y-1 pl-6 marker:text-brand">{b.items.map((t, j) => <li key={j}><Inline text={t} /></li>)}</ul>;
        if (b.kind === "ol") return <ol key={i} className="list-decimal space-y-1 pl-6 marker:text-brand">{b.items.map((t, j) => <li key={j}><Inline text={t} /></li>)}</ol>;
        const lines = "lines" in b ? b.lines : [];
        return <p key={i} className="break-words">{lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}<Inline text={l} /></Fragment>)}</p>;
      })}
    </div>
  );
}

/** Plain-text excerpt for list cards (formatting markers removed). */
export function excerpt(content: string, max = 160): string {
  const t = content.replace(/^#{1,2}\s+/gm, "").replace(/^\s*[-*]\s+/gm, "• ").replace(/\*\*|`/g, "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max).trimEnd()}…` : t;
}
