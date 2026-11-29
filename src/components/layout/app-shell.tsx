"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, ClipboardCheck, GraduationCap, HardDrive, LayoutDashboard, ListChecks, Menu, NotebookPen, X } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Bosh sahifa", icon: LayoutDashboard },
  { href: "/quiz", label: "Test ishlash", icon: ListChecks },
  { href: "/exam", label: "Imtihon rejimi", icon: ClipboardCheck },
  { href: "/progress", label: "Natijalarim", icon: BarChart3 },
  { href: "/notes", label: "Qaydlar", icon: NotebookPen },
];

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-3 rounded-xl">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent shadow-lg shadow-primary/30">
        <GraduationCap className="h-6 w-6 text-white" />
      </span>
      <span className="leading-tight">
        <span className="block text-lg font-bold tracking-tight text-foreground">UniPrep</span>
        <span className="block text-[11px] text-muted-foreground">O‘rgan • Mashq qil • Yut</span>
      </span>
    </Link>
  );
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Asosiy menyu" className="mt-8 flex flex-col gap-1.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link key={href} href={href} onClick={onNavigate} aria-current={active ? "page" : undefined}
            className={cn("group relative flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-all duration-200",
              active ? "bg-gradient-to-r from-primary/25 to-accent/15 text-foreground" : "text-muted-foreground hover:bg-white/5 hover:text-foreground")}>
            {active && <span className="absolute bottom-2 left-0 top-2 w-1 rounded-r-full bg-gradient-to-b from-primary to-accent" />}
            <Icon className={cn("h-[18px] w-[18px] transition-colors", active ? "text-brand" : "text-[#6f7b99] group-hover:text-foreground")} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col px-4 py-6">
      <div className="px-2"><Logo /></div>
      <NavList onNavigate={onNavigate} />
      <div className="mt-auto rounded-xl border border-border bg-card/60 px-4 py-3 text-xs text-muted-foreground">
        <p className="font-medium text-foreground">UniPrep</p>
        <p>Versiya 1.0.0</p>
      </div>
    </div>
  );
}

const TITLES: Record<string, string> = { "/": "Bosh sahifa", "/quiz": "Test ishlash", "/exam": "Imtihon rejimi", "/progress": "Natijalarim", "/notes": "Qaydlar" };

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open]);
  const key = Object.keys(TITLES).find((k) => (k === "/" ? pathname === "/" : pathname.startsWith(k))) ?? "/";

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-border bg-sidebar lg:block"><SidebarBody /></aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside role="dialog" aria-modal="true" aria-label="Navigatsiya" className="animate-fade-up absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-border bg-sidebar shadow-2xl">
            <button onClick={() => setOpen(false)} aria-label="Menyuni yopish" className="absolute right-3 top-4 cursor-pointer rounded-lg p-2 text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"><X className="h-5 w-5" /></button>
            <SidebarBody onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
        <button onClick={() => setOpen(true)} aria-label="Menyuni ochish" className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border bg-card transition-colors hover:bg-muted lg:hidden"><Menu className="h-5 w-5" /></button>
        <div className="min-w-0">
          <p className="hidden text-xs text-muted-foreground sm:block">UniPrep</p>
          <h1 className="truncate text-lg font-bold leading-tight tracking-tight sm:text-xl">{TITLES[key]}</h1>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span title={key === "/notes" ? "Qaydlar PostgreSQL bazasida saqlanadi" : "Natijalaringiz faqat shu brauzerda saqlanadi"} className="hidden items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground sm:inline-flex">
            <HardDrive className="h-3.5 w-3.5" /> {key === "/notes" ? "Qaydlar bazada saqlanadi" : "Ma’lumotlar shu qurilmada saqlanadi"}
          </span>
        </div>
      </header>

      <main className="mx-auto w-full min-w-0 max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
    </div>
  );
}
