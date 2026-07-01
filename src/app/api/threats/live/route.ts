// REAL live threats — reads actual ThreatEvent rows from the DB (logged by the proxy).
import { NextResponse } from "next/server";
import { getRecentThreats, getThreatStats } from "@/lib/sentinelos/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [items, stats] = await Promise.all([getRecentThreats(50), getThreatStats()]);
    return NextResponse.json({
      items,
      stats: {
        blockedToday: stats.blockedToday,
        blockedRate: Number(stats.blockedRate.toFixed(1)),
        topType: stats.topType,
        sourceCountries: stats.sourceCountries,
        activeThreats: stats.activeThreats,
      },
    });
  } catch (e) {
    return NextResponse.json({ items: [], stats: null, error: String(e) }, { status: 500 });
  }
}
