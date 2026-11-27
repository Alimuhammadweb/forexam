import type { Metadata } from "next";
import { CatalogGate } from "@/components/ui/states";
import { ProgressView } from "@/components/progress/progress-view";
import { loadCatalog } from "@/lib/catalog";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Natijalarim" };

export default async function ProgressPage() {
  const { subjects, error } = await loadCatalog();
  return <CatalogGate error={error} empty={subjects.length === 0}><ProgressView subjects={subjects} /></CatalogGate>;
}
