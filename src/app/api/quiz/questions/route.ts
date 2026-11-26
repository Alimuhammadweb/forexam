import { NextRequest, NextResponse } from "next/server";
import { getQuizQuestions } from "@/lib/queries";
import type { DifficultyFilter } from "@/lib/types";

export const dynamic = "force-dynamic";
const DIFFS = new Set(["all", "easy", "medium", "hard"]);

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const subjectId = p.get("subjectId") ?? undefined;
  const topicId = p.get("topicId") ?? undefined;
  const difficulty = (p.get("difficulty") ?? "all").toLowerCase();
  const count = Number.parseInt(p.get("count") ?? "10", 10);

  if (!subjectId && !topicId) return NextResponse.json({ error: "subjectId or topicId is required" }, { status: 400 });
  if (!DIFFS.has(difficulty)) return NextResponse.json({ error: "Invalid difficulty" }, { status: 400 });
  if (!Number.isInteger(count) || count < 1 || count > 100) return NextResponse.json({ error: "count must be 1-100" }, { status: 400 });

  try {
    const questions = await getQuizQuestions({ subjectId, topicId, difficulty: difficulty as DifficultyFilter, count });
    return NextResponse.json({ questions });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Failed to load questions" }, { status: 500 });
  }
}
