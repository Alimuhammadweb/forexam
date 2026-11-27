import { NextRequest, NextResponse } from "next/server";
import { checkAnswers } from "@/lib/queries";
import { parseSubmissions } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Noto‘g‘ri so‘rov" }, { status: 400 }); }
  const submissions = parseSubmissions((body as { answers?: unknown } | null)?.answers);
  if (!submissions) return NextResponse.json({ error: "Javoblar ro‘yxati noto‘g‘ri" }, { status: 400 });
  try {
    return NextResponse.json({ results: await checkAnswers(submissions) });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Javoblarni tekshirib bo‘lmadi" }, { status: 500 });
  }
}
