import { NextRequest, NextResponse } from "next/server";
import { deleteNote, getNote, updateNote } from "@/lib/notes-db";
import { bad, fail, readJson } from "@/lib/notes-api";
import { parseNoteInput } from "@/lib/note-validation";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  try {
    const r = await getNote(id);
    return r ? NextResponse.json(r) : NextResponse.json({ error: "Qayd topilmadi" }, { status: 404 });
  } catch (e) { return fail(e, "Qaydni yuklab bo‘lmadi"); }
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const body = await readJson(req); if (body === undefined) return bad();
  const input = parseNoteInput(body); if (!input.ok) return bad(input.error);
  try { return NextResponse.json({ note: await updateNote(id, input.value) }); } catch (e) { return fail(e, "Qaydni saqlab bo‘lmadi"); }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  try { await deleteNote(id); return NextResponse.json({ ok: true }); } catch (e) { return fail(e, "Qaydni o‘chirib bo‘lmadi"); }
}
