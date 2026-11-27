import { NextRequest, NextResponse } from "next/server";
import { getTopics } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const subjectId = req.nextUrl.searchParams.get("subjectId") ?? undefined;
    return NextResponse.json({ topics: await getTopics(subjectId) });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Mavzularni yuklab bo‘lmadi" }, { status: 500 });
  }
}
