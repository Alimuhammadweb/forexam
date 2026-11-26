import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { AppShell } from "@/components/layout/app-shell";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "UniPrep — Study · Practice · Excel", template: "%s · UniPrep" },
  description: "University final exam preparation: topic quizzes, practice tests, and realistic exam simulations.",
};
export const viewport: Viewport = { themeColor: "#0b1237", width: "device-width", initialScale: 1 };

const themeScript = `try{if(localStorage.getItem("uniprep:theme")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={GeistSans.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body className="min-h-screen antialiased"><AppShell>{children}</AppShell></body>
    </html>
  );
}
