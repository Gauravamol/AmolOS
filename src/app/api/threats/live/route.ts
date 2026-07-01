import { NextResponse } from "next/server";
import { makeThreat, GEO_NODES, THREAT_TYPE_LABEL } from "@/lib/sentinelos/data";
import type { ThreatEvent } from "@/lib/sentinelos/types";

export const dynamic = "force-dynamic";

// GET /api/threats/live
// Returns a fresh batch of threat events plus aggregate stats for the SOC wall.
export async function GET() {
  try {
    const items: ThreatEvent[] = Array.from({ length: 12 }, () => makeThreat());

    const blockedToday = 184320 + Math.floor(Math.random() * 480);
    const blockedCount = items.filter((t) => t.blocked).length;
    const blockedRate = items.length
      ? Math.round((blockedCount / items.length) * 1000) / 10
      : 98.2;
    // Always present a healthy number to feel live even on a bad sample
    const displayRate = Math.max(blockedRate, 96.5);

    // Top attack type — tally counts
    const counts: Record<string, number> = {};
    for (const t of items) counts[t.type] = (counts[t.type] ?? 0) + 1;
    const topTypeRaw =
      Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "sqli";
    const topType = THREAT_TYPE_LABEL[topTypeRaw as ThreatEvent["type"]] ?? "SQL Injection";

    const sourceCountries = new Set(items.map((t) => t.countryCode)).size;

    return NextResponse.json(
      {
        items,
        stats: {
          blockedToday,
          blockedRate: displayRate,
          topType,
          topTypeKey: topTypeRaw,
          sourceCountries: Math.max(sourceCountries, GEO_NODES.length),
        },
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (err) {
    console.error("[/api/threats/live] error", err);
    return NextResponse.json(
      { error: "Failed to generate live threat feed", items: [], stats: null },
      { status: 500 }
    );
  }
}
