import type { LucideIcon } from "lucide-react";
import { Database, Inbox, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function EmptyState({ icon: Icon = Inbox, title, text, action, className }: { icon?: LucideIcon; title: string; text?: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border px-6 py-10 text-center", className)}>
      <div className="mb-1 flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground"><Icon className="h-6 w-6" /></div>
      <p className="font-semibold">{title}</p>
      {text && <p className="max-w-sm text-sm text-muted-foreground">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Spinner({ label = "Yuklanmoqda…" }: { label?: string }) {
  return <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{label}</div>;
}

export function ErrorNote({ message }: { message: string }) {
  return <div role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">{message}</div>;
}

/** Shown by every page when the catalog cannot be loaded or is empty. */
export function CatalogGate({ error, empty, children }: { error: string | null; empty: boolean; children: React.ReactNode }) {
  if (error) {
    return (
      <Card className="mx-auto mt-8 max-w-xl p-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-danger/10 text-danger"><Database className="h-6 w-6" /></div>
        <h2 className="text-lg font-semibold">Savollar bazasiga ulanib bo‘lmadi</h2>
        <p className="mt-1 text-sm text-muted-foreground">PostgreSQL ishlayotganini va <code className="rounded bg-muted px-1.5 py-0.5">.env</code> faylidagi <code className="rounded bg-muted px-1.5 py-0.5">DATABASE_URL</code> to‘g‘riligini tekshiring, so‘ng migratsiyalarni qo‘llang.</p>
        <p className="mt-3 break-words rounded-lg bg-muted px-3 py-2 text-left font-mono text-xs text-muted-foreground">{error.slice(0, 220)}</p>
      </Card>
    );
  }
  if (empty) {
    return (
      <Card className="mx-auto mt-8 max-w-xl p-8">
        <EmptyState icon={Database} title="Hozircha savollar yo‘q" text="Baza ulangan, lekin bo‘sh. Savollar bankini import qiling (README_IMPORT.md), so‘ng sahifani yangilang."
          action={<code className="rounded-lg bg-muted px-3 py-2 text-sm">npm run db:seed -- --confirm-db=…</code>} />
      </Card>
    );
  }
  return <>{children}</>;
}
