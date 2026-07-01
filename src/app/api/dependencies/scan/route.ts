// REAL dependency scan — reads THIS project's package.json + evaluates advisories.
import { NextResponse } from "next/server";
import { scanDependencies } from "@/lib/sentinelos/engine/dependencies";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const result = await scanDependencies("package.json");
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
