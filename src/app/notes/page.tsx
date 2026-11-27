import type { Metadata } from "next";
import { NotesView } from "@/components/notes/notes-view";
import { loadCatalog } from "@/lib/catalog";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Qaydlar" };

/** Notes live in localStorage; the catalog is only used to link a note to a subject, so the page also works if the database is down. */
export default async function NotesPage() {
  const { subjects } = await loadCatalog();
  return <NotesView subjects={subjects} />;
}
