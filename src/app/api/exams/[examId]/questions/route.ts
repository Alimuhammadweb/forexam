import { NextRequest, NextResponse } from "next/server";
import { getExamQuestions } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, ctx: { params: Promise<{ examId: string }> }) {
  const { examId } = await ctx.params;
  const raw = req.nextUrl.searchParams.get("count");
  const count = raw ? Number.parseInt(raw, 10) : undefined;
  if (raw && (!Number.isInteger(count) || (count as number) < 1 || (count as number) > 200)) {
    return NextResponse.json({ error: "Invalid count" }, { status: 400 });
  }
  try {
    const data = await getExamQuestions(examId, count);
    if (!data) return NextResponse.json({ error: "Exam not found" }, { status: 404 });
    return NextResponse.json(data);
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Failed to load exam" }, { status: 500 });
  }
}
