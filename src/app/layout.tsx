import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { AppShell } from "@/components/layout/app-shell";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "UniPrep — O‘rgan · Mashq qil · Muvaffaqiyat qozon", template: "%s · UniPrep" },
  description: "Universitet yakuniy imtihonlariga tayyorgarlik: mavzuli testlar, mashqlar va real imtihon rejimi.",
};
export const viewport: Viewport = { themeColor: "#0a0e1a", colorScheme: "dark", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-screen antialiased"><AppShell>{children}</AppShell></body>
    </html>
  );
}
