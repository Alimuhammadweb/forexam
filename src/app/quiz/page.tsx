import type { Metadata } from "next";
import { CatalogGate } from "@/components/ui/states";
import { QuizView } from "@/components/quiz/quiz-view";
import { loadCatalog } from "@/lib/catalog";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Test ishlash" };

export default async function QuizPage({ searchParams }: { searchParams: Promise<{ subject?: string; topic?: string; resume?: string }> }) {
  const sp = await searchParams;
  const { subjects, error } = await loadCatalog();
  return (
    <CatalogGate error={error} empty={subjects.length === 0}>
      <QuizView subjects={subjects} initialSubject={sp.subject} initialTopic={sp.topic} resume={sp.resume === "1"} />
    </CatalogGate>
  );
}
