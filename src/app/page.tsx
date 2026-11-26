import { CatalogGate } from "@/components/ui/states";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { loadCatalog } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { subjects, error } = await loadCatalog();
  return <CatalogGate error={error} empty={subjects.length === 0}><DashboardView subjects={subjects} /></CatalogGate>;
}
