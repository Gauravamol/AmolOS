// REAL IP intelligence — queries the DB for that IP's actual attack history.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { geoLookup } from "@/lib/sentinelos/geoip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const ip = new URL(req.url).searchParams.get("ip")?.trim();
  if (!ip) {
    return NextResponse.json({ error: "ip query param required" }, { status: 400 });
  }

  const geo = geoLookup(ip);

  // Real history from the DB
  const [total, blocked, byType, firstSeen, lastSeen, onBlocklist] = await Promise.all([
    db.threatEvent.count({ where: { sourceIp: ip } }),
    db.threatEvent.count({ where: { sourceIp: ip, blocked: true } }),
    db.threatEvent.groupBy({ by: ["type"], where: { sourceIp: ip }, _count: true, orderBy: { _count: { type: "desc" } }, take: 5 }),
    db.threatEvent.findFirst({ where: { sourceIp: ip }, orderBy: { timestamp: "asc" }, select: { timestamp: true } }),
    db.threatEvent.findFirst({ where: { sourceIp: ip }, orderBy: { timestamp: "desc" }, select: { timestamp: true } }),
    db.ipBlocklist.findUnique({ where: { ip } }),
  ]);

  // Abuse confidence = real ratio of blocked attacks to total, scaled
  const abuseConfidence = total > 0 ? Math.round(Math.min(100, (blocked / Math.max(total, 1)) * 100)) : 0;

  return NextResponse.json({
    ip,
    country: geo?.country || null,
    countryCode: geo?.countryCode || null,
    city: geo?.city || null,
    lat: geo?.lat || null,
    lng: geo?.lng || null,
    asn: geo?.asn || null,
    reputation: total === 0 ? "clean" : abuseConfidence > 75 ? "malicious" : abuseConfidence > 40 ? "suspicious" : "low-risk",
    abuseConfidence,
    totalAttacks: total,
    blockedAttacks: blocked,
    attackTypes: byType.map((t) => ({ type: t.type, count: t._count.type })),
    firstSeen: firstSeen?.timestamp || null,
    lastSeen: lastSeen?.timestamp || null,
    blocked: !!onBlocklist,
  });
}
