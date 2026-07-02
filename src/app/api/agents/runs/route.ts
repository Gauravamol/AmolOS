// Real agent run history — drives the agent activity feed from DB rows.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const agentId = url.searchParams.get("agentId");
    const limit = parseInt(url.searchParams.get("limit") || "10", 10);
    const where: any = {};
    if (agentId) where.agentId = agentId;
    const runs = await db.agentRun.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      select: { id: true, agentId: true, status: true, action: true, detail: true, target: true, createdAt: true },
    });
    return NextResponse.json({ runs });
  } catch (e) {
    return NextResponse.json({ runs: [], error: String(e) }, { status: 500 });
  }
}
