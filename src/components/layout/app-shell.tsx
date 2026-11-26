"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, ClipboardCheck, GraduationCap, HardDrive, LayoutDashboard, ListChecks, Menu, Moon, Sun, X } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/quiz", label: "Quiz", icon: ListChecks },
  { href: "/exam", label: "Exam Mode", icon: ClipboardCheck },
  { href: "/progress", label: "My Progress", icon: BarChart3 },
];

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-3">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent shadow-lg shadow-primary/30">
        <GraduationCap className="h-6 w-6 text-white" />
      </span>
      <span className="leading-tight">
        <span className="block text-lg font-bold tracking-tight text-white">UniPrep</span>
        <span className="block text-[11px] text-slate-400">Study • Practice • Excel</span>
      </span>
    </Link>
  );
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="mt-8 flex flex-col gap-1.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link key={href} href={href} onClick={onNavigate} aria-current={active ? "page" : undefined}
            className={cn("group relative flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-all duration-200",
              active ? "bg-gradient-to-r from-primary/30 to-accent/20 text-white" : "text-slate-400 hover:bg-white/5 hover:text-white")}>
            {active && <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-gradient-to-b from-primary to-accent" />}
            <Icon className={cn("h-[18px] w-[18px] transition-colors", active ? "text-white" : "text-slate-500 group-hover:text-slate-200")} />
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
      <div className="mt-auto rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs text-slate-400">
        <p className="font-medium text-slate-200">UniPrep</p>
        <p>Version 1.0.0</p>
      </div>
    </div>
  );
}

function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("uniprep:theme", next ? "dark" : "light"); } catch { /* ignore */ }
  };
  return (
    <button onClick={toggle} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-border bg-card text-muted-foreground transition-colors hover:text-foreground">
      {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </button>
  );
}

const TITLES: Record<string, string> = { "/": "Dashboard", "/quiz": "Quiz", "/exam": "Exam Mode", "/progress": "My Progress" };

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const key = Object.keys(TITLES).find((k) => (k === "/" ? pathname === "/" : pathname.startsWith(k))) ?? "/";

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 bg-sidebar lg:block"><SidebarBody /></aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="animate-fade-up absolute inset-y-0 left-0 w-72 bg-sidebar shadow-2xl">
            <button onClick={() => setOpen(false)} aria-label="Close menu" className="absolute right-3 top-4 cursor-pointer rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
            <SidebarBody onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
        <button onClick={() => setOpen(true)} aria-label="Open menu" className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-border bg-card lg:hidden"><Menu className="h-5 w-5" /></button>
        <div className="min-w-0">
          <p className="hidden text-xs text-muted-foreground sm:block">UniPrep</p>
          <h1 className="truncate text-lg font-bold leading-tight tracking-tight sm:text-xl">{TITLES[key]}</h1>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span title="Your progress is saved in this browser only" className="hidden items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground sm:inline-flex">
            <HardDrive className="h-3.5 w-3.5" /> Progress saved on this device
          </span>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
    </div>
  );
}
