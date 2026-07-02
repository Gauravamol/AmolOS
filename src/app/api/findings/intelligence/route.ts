// Finding intelligence — the full picture: finding + evidence + history + remediation (Section 6).
import { NextResponse } from "next/server";
import { getFindingIntelligence } from "@/lib/sentinelos/findings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const findingType = url.searchParams.get("type") as "vulnerability" | "secret" | null;
    const findingId = url.searchParams.get("id");
    if (!findingType || !findingId) {
      return NextResponse.json({ error: "type and id required" }, { status: 400 });
    }
    const intel = await getFindingIntelligence(findingType, findingId);
    if (!intel) return NextResponse.json({ error: "finding not found" }, { status: 404 });
    return NextResponse.json(intel);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
