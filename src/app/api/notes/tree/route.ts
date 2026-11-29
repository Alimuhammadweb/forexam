import { NextResponse } from "next/server";
import { getNotesTree } from "@/lib/notes-db";
import { fail } from "@/lib/notes-api";
export const dynamic = "force-dynamic";
export async function GET() { try { return NextResponse.json(await getNotesTree()); } catch (e) { return fail(e, "Fanlar ro‘yxatini yuklab bo‘lmadi"); } }
