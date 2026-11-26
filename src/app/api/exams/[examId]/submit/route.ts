import { NextRequest, NextResponse } from "next/server";
import { gradeExam } from "@/lib/queries";
import { parseSubmissions } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, ctx: { params: Promise<{ examId: string }> }) {
  const { examId } = await ctx.params;
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  const submissions = parseSubmissions((body as { answers?: unknown } | null)?.answers);
  if (!submissions) return NextResponse.json({ error: "answers must be a non-empty array of {questionId, optionId}" }, { status: 400 });
  try {
    const results = await gradeExam(examId, submissions);
    if (!results) return NextResponse.json({ error: "No valid exam questions submitted" }, { status: 400 });
    return NextResponse.json({ results });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Failed to grade exam" }, { status: 500 });
  }
}
