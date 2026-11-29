import "server-only";
import { NextResponse } from "next/server";
import { NoteError } from "@/lib/notes-db";

export const FAIL = "Qaydlar bilan ishlashda xatolik yuz berdi";
export function fail(e: unknown, fallback = FAIL) {
  if (e instanceof NoteError) return NextResponse.json({ error: e.message }, { status: e.status });
  console.error("[notes]", e instanceof Error ? e.message : e);
  return NextResponse.json({ error: fallback }, { status: 500 });
}
export async function readJson(req: Request): Promise<unknown | undefined> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 2_000_000) return undefined;
  try { return await req.json(); } catch { return undefined; }
}
export const bad = (msg = "Noto‘g‘ri so‘rov") => NextResponse.json({ error: msg }, { status: 400 });
