// Event stream — the SOC reads this for real activity (Section 7+8).
import { NextResponse } from "next/server";
import { getEventStream } from "@/lib/sentinelos/events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const types = url.searchParams.get("types")?.split(",").filter(Boolean);
    const limit = parseInt(url.searchParams.get("limit") || "30", 10);
    const events = await getEventStream(limit, types);
    return NextResponse.json({
      events: events.map((e) => ({
        id: e.id,
        type: e.type,
        payload: JSON.parse(e.payload),
        processedAt: e.processedAt,
        createdAt: e.createdAt,
      })),
    });
  } catch (e) {
    return NextResponse.json({ events: [], error: String(e) }, { status: 500 });
  }
}
