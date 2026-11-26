import { NextResponse } from "next/server";
import { getCatalog } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ subjects: await getCatalog() });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Failed to load subjects" }, { status: 500 });
  }
}
