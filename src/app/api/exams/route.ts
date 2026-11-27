import { NextRequest, NextResponse } from "next/server";
import { getCatalog } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const subjectId = req.nextUrl.searchParams.get("subjectId");
    const subjects = await getCatalog();
    const exams = subjects.filter((s) => !subjectId || s.id === subjectId).flatMap((s) => s.exams.map((e) => ({ ...e, subjectId: s.id })));
    return NextResponse.json({ exams });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Imtihonlarni yuklab bo‘lmadi" }, { status: 500 });
  }
}
