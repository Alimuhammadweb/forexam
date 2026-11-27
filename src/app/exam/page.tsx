import type { Metadata } from "next";
import { CatalogGate } from "@/components/ui/states";
import { ExamView } from "@/components/exam/exam-view";
import { loadCatalog } from "@/lib/catalog";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Imtihon rejimi" };

export default async function ExamPage({ searchParams }: { searchParams: Promise<{ subject?: string }> }) {
  const sp = await searchParams;
  const { subjects, error } = await loadCatalog();
  return (
    <CatalogGate error={error} empty={subjects.length === 0}>
      <ExamView subjects={subjects} initialSubject={sp.subject} />
    </CatalogGate>
  );
}
