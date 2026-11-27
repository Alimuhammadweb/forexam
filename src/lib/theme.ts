import { BookOpen, BrainCircuit, Code2, Landmark, Languages, MessagesSquare, Sigma, type LucideIcon } from "lucide-react";

export interface SubjectTheme {
  icon: string; iconWrap: string; text: string; bar: string; softBg: string; border: string; gradient: string; ring: string;
}

/** Dark-only palette: every colour is chosen to be readable on the dark card surface. */
export const SUBJECT_THEMES: Record<string, SubjectTheme> = {
  amber: { icon: "text-amber-300", iconWrap: "bg-amber-400/12", text: "text-amber-300", bar: "bg-amber-400", softBg: "bg-amber-400/8", border: "border-amber-400/40", gradient: "from-amber-400 to-orange-500", ring: "ring-amber-400/30" },
  violet: { icon: "text-violet-300", iconWrap: "bg-violet-400/12", text: "text-violet-300", bar: "bg-violet-400", softBg: "bg-violet-400/8", border: "border-violet-400/40", gradient: "from-violet-400 to-purple-600", ring: "ring-violet-400/30" },
  blue: { icon: "text-blue-300", iconWrap: "bg-blue-400/12", text: "text-blue-300", bar: "bg-blue-400", softBg: "bg-blue-400/8", border: "border-blue-400/40", gradient: "from-blue-400 to-indigo-600", ring: "ring-blue-400/30" },
  emerald: { icon: "text-emerald-300", iconWrap: "bg-emerald-400/12", text: "text-emerald-300", bar: "bg-emerald-400", softBg: "bg-emerald-400/8", border: "border-emerald-400/40", gradient: "from-emerald-400 to-teal-600", ring: "ring-emerald-400/30" },
};

export const themeFor = (color: string): SubjectTheme => SUBJECT_THEMES[color] ?? SUBJECT_THEMES.blue;

export const SUBJECT_ICONS: Record<string, LucideIcon> = {
  landmark: Landmark, code: Code2, sigma: Sigma, languages: Languages, messages: MessagesSquare, brain: BrainCircuit, "book-open": BookOpen,
};
export const iconFor = (name: string): LucideIcon => SUBJECT_ICONS[name] ?? BookOpen;
