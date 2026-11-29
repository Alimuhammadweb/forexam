import { NextRequest, NextResponse } from "next/server";
import { createNote, listNotes } from "@/lib/notes-db";
import { bad, fail, readJson } from "@/lib/notes-api";
import { isImportance, parseNoteInput } from "@/lib/note-validation";
import type { NoteSort } from "@/lib/note-types";

export const dynamic = "force-dynamic";
const SORTS: NoteSort[] = ["order", "newest", "oldest", "title"];

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const importance = sp.get("importance"), origin = sp.get("origin"), sort = (sp.get("sort") ?? "order") as NoteSort;
  const limit = Number.parseInt(sp.get("limit") ?? "60", 10), offset = Number.parseInt(sp.get("offset") ?? "0", 10);
  if ((importance && !isImportance(importance)) || (origin && origin !== "IMPORTED" && origin !== "USER") || !SORTS.includes(sort) || !(limit >= 1 && limit <= 500) || !(offset >= 0)) return bad("So‘rov parametrlari noto‘g‘ri");
  const q = sp.get("q")?.slice(0, 200) || undefined;
  try {
    return NextResponse.json(await listNotes({
      subjectId: sp.get("subjectId") || undefined, topicId: sp.get("topicId") || undefined, subtopicId: sp.get("subtopicId") || undefined,
      importance: (importance as never) || undefined, origin: (origin as never) || undefined, q, sort, limit, offset,
    }));
  } catch (e) { return fail(e, "Qaydlarni yuklab bo‘lmadi"); }
}

export async function POST(req: NextRequest) {
  const body = await readJson(req); if (body === undefined) return bad();
  const input = parseNoteInput(body); if (!input.ok) return bad(input.error);
  try { return NextResponse.json({ note: await createNote(input.value) }, { status: 201 }); } catch (e) { return fail(e, "Qaydni saqlab bo‘lmadi"); }
}
