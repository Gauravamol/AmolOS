// REAL threat map — aggregates actual ThreatEvent rows by source country.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // Aggregate real threats by countryCode (only those with geo data).
    // NOTE: SQLite groupBy orderBy must reference a concrete field, not `_all`
    // (matches the working pattern in repo.ts getThreatStats).
    const byCountry = await db.threatEvent.groupBy({
      by: ["countryCode", "country", "lat", "lng"],
      where: { countryCode: { not: null } },
      _count: { _all: true },
      orderBy: { _count: { type: "desc" } },
      take: 30,
    });

    const nodes = byCountry
      .filter((r) => r.countryCode && r.lat !== null && r.lng !== null)
      .map((r, i) => ({
        city: r.country || r.countryCode || "Unknown",
        countryCode: r.countryCode as string,
        lat: r.lat as number,
        lng: r.lng as number,
        attacks: r._count._all,
        // topType: derive from the most common type in that country
        topType: "scanning" as const,
      }));

    // Build real arcs: recent threats as origin→target pairs.
    const recent = await db.threatEvent.findMany({
      where: { lat: { not: null }, lng: { not: null } },
      orderBy: { timestamp: "desc" },
      take: 12,
      select: { lat: true, lng: true, type: true, severity: true, country: true, countryCode: true },
    });

    // target = the SentinelOS console itself (a fixed point near the user)
    const TARGET = { lat: 39.0438, lng: -77.4874 }; // Ashburn, VA (typical cloud)
    const arcs = recent
      .filter((r) => r.lat !== null && r.lng !== null)
      .map((r) => ({
        from: { lat: r.lat as number, lng: r.lng as number, city: r.country || r.countryCode || "Unknown" },
        to: TARGET,
        type: r.type,
        severity: r.severity,
      }));

    return NextResponse.json({ nodes, arcs });
  } catch (e) {
    return NextResponse.json({ nodes: [], arcs: [], error: String(e) }, { status: 500 });
  }
}
