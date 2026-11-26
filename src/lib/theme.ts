import { BookOpen, Code2, Landmark, Languages, Sigma, type LucideIcon } from "lucide-react";

export interface SubjectTheme {
  icon: string; iconWrap: string; text: string; bar: string; softBg: string; border: string; gradient: string; ring: string;
}

export const SUBJECT_THEMES: Record<string, SubjectTheme> = {
  amber: { icon: "text-amber-600 dark:text-amber-400", iconWrap: "bg-amber-500/12", text: "text-amber-700 dark:text-amber-300", bar: "bg-amber-500", softBg: "bg-amber-500/8", border: "border-amber-500/25", gradient: "from-amber-500 to-orange-500", ring: "ring-amber-500/40" },
  violet: { icon: "text-violet-600 dark:text-violet-400", iconWrap: "bg-violet-500/12", text: "text-violet-700 dark:text-violet-300", bar: "bg-violet-500", softBg: "bg-violet-500/8", border: "border-violet-500/25", gradient: "from-violet-500 to-purple-600", ring: "ring-violet-500/40" },
  blue: { icon: "text-blue-600 dark:text-blue-400", iconWrap: "bg-blue-500/12", text: "text-blue-700 dark:text-blue-300", bar: "bg-blue-500", softBg: "bg-blue-500/8", border: "border-blue-500/25", gradient: "from-blue-500 to-indigo-600", ring: "ring-blue-500/40" },
  emerald: { icon: "text-emerald-600 dark:text-emerald-400", iconWrap: "bg-emerald-500/12", text: "text-emerald-700 dark:text-emerald-300", bar: "bg-emerald-500", softBg: "bg-emerald-500/8", border: "border-emerald-500/25", gradient: "from-emerald-500 to-teal-600", ring: "ring-emerald-500/40" },
};

export const themeFor = (color: string): SubjectTheme => SUBJECT_THEMES[color] ?? SUBJECT_THEMES.blue;

export const SUBJECT_ICONS: Record<string, LucideIcon> = {
  landmark: Landmark, code: Code2, sigma: Sigma, languages: Languages, "book-open": BookOpen,
};
export const iconFor = (name: string): LucideIcon => SUBJECT_ICONS[name] ?? BookOpen;
