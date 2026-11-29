import { NextRequest, NextResponse } from "next/server";
import { importLocalNotes } from "@/lib/notes-db";
import { bad, fail, readJson } from "@/lib/notes-api";
import { parseLocalNotes } from "@/lib/note-validation";
export const dynamic = "force-dynamic";
/** One-time, idempotent transfer of personal notes from the old browser storage into PostgreSQL. */
export async function POST(req: NextRequest) {
  const body = await readJson(req); if (body === undefined) return bad();
  const parsed = parseLocalNotes(body); if (!parsed) return bad("Qaydlar ro‘yxati noto‘g‘ri");
  try { return NextResponse.json({ ...(await importLocalNotes(parsed.notes)), skipped: parsed.skipped }); } catch (e) { return fail(e, "Qaydlarni ko‘chirib bo‘lmadi"); }
}
