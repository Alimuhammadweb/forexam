import "server-only";
import { getCatalog } from "@/lib/queries";
import type { SubjectInfo } from "@/lib/types";

export async function loadCatalog(): Promise<{ subjects: SubjectInfo[]; error: string | null }> {
  try {
    return { subjects: await getCatalog(), error: null };
  } catch (e) {
    console.error("[catalog]", e);
    return { subjects: [], error: e instanceof Error ? e.message : "Unknown database error" };
  }
}
