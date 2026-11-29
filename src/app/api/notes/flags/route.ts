import { NextRequest, NextResponse } from "next/server";
import { listFlags } from "@/lib/notes-db";
import { bad, fail } from "@/lib/notes-api";
export const dynamic = "force-dynamic";
const STATUSES = ["UNRESOLVED", "MISSING", "CORRECTED", "INFO"];
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams, status = sp.get("status");
  if (status && !STATUSES.includes(status)) return bad("Holat noto‘g‘ri");
  try { return NextResponse.json({ flags: await listFlags({ subjectId: sp.get("subjectId") || undefined, topicId: sp.get("topicId") || undefined, status: (status as never) || undefined }) }); }
  catch (e) { return fail(e, "Tekshiruv ro‘yxatini yuklab bo‘lmadi"); }
}
