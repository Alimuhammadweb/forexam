import type { Metadata } from "next";
import { Suspense } from "react";
import { NotesView } from "@/components/notes/notes-view";
import { Spinner } from "@/components/ui/states";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Qaydlar" };

/** Notes are loaded from PostgreSQL through /api/notes*; the view keeps its navigation state in the URL. */
export default function NotesPage() {
  return <Suspense fallback={<Spinner label="Qaydlar yuklanmoqda…" />}><NotesView /></Suspense>;
}
