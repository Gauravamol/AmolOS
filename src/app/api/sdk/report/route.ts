// REAL SDK ingestion endpoint — accepts threat reports from an amolos SDK
// installed in a protected application. Writes real ThreatEvent rows.
// Authenticated via a simple bearer API key (validated against ApiKey table).
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logThreat } from "@/lib/sentinelos/repo";
import { geoLookup } from "@/lib/sentinelos/geoip";
import { createHash } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return NextResponse.json({ error: "Missing API key. Send Authorization: Bearer <key>." }, { status: 401 });
    }
    const keyHash = createHash("sha256").update(token).digest("hex");
    const apiKey = await db.apiKey.findUnique({ where: { keyHash } });
    if (!apiKey || apiKey.revokedAt) {
      return NextResponse.json({ error: "Invalid or revoked API key." }, { status: 401 });
    }
    // update lastUsed
    await db.apiKey.update({ where: { id: apiKey.id }, data: { lastUsed: new Date() } });

    const body = await req.json().catch(() => ({}));
    const events = Array.isArray(body.events) ? body.events : [];
    if (events.length === 0) {
      return NextResponse.json({ accepted: 0 });
    }
    if (events.length > 1000) {
      return NextResponse.json({ error: "Too many events in one batch (max 1000)." }, { status: 413 });
    }

    let accepted = 0;
    for (const ev of events) {
      if (typeof ev.type !== "string" || typeof ev.sourceIp !== "string") continue;
      const geo = geoLookup(ev.sourceIp);
      await db.threatEvent.create({
        data: {
          type: ev.type,
          sourceIp: ev.sourceIp,
          target: typeof ev.target === "string" ? ev.target : "external-app",
          severity: ev.severity || "medium",
          blocked: ev.blocked !== false,
          payload: typeof ev.payload === "string" ? ev.payload.slice(0, 1000) : null,
          rule: ev.rule || "SDK-REPORT",
          userAgent: typeof ev.userAgent === "string" ? ev.userAgent.slice(0, 500) : null,
          country: geo?.country,
          countryCode: geo?.countryCode,
          lat: geo?.lat ?? null,
          lng: geo?.lng ?? null,
          asn: geo?.asn,
        },
      });
      accepted++;
    }

    return NextResponse.json({ accepted, organizationId: apiKey.organizationId });
  } catch (e) {
    return NextResponse.json({ error: "ingestion failed", detail: String(e) }, { status: 500 });
  }
}
