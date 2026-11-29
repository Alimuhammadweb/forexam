import { NextRequest, NextResponse } from "next/server";
import { getTopicReader } from "@/lib/notes-db";
import { bad, fail } from "@/lib/notes-api";
import { isImportance } from "@/lib/note-validation";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest, ctx: { params: Promise<{ topicId: string }> }) {
  const { topicId } = await ctx.params;
  const imp = req.nextUrl.searchParams.get("importance");
  if (imp && !isImportance(imp)) return bad("Muhimlik darajasi noto‘g‘ri");
  try {
    const t = await getTopicReader(topicId, imp ? (imp as never) : undefined);
    return t ? NextResponse.json({ topic: t }) : NextResponse.json({ error: "Mavzu topilmadi" }, { status: 404 });
  } catch (e) { return fail(e, "Mavzuni yuklab bo‘lmadi"); }
}
