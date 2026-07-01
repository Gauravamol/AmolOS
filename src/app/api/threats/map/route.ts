import { NextResponse } from "next/server";
import { GEO_NODES } from "@/lib/sentinelos/data";
import type { GeoNode, ThreatEvent } from "@/lib/sentinelos/types";

export const dynamic = "force-dynamic";

const ALL_TYPES: ThreatEvent["type"][] = [
  "sqli",
  "xss",
  "bruteforce",
  "ddos",
  "path-traversal",
  "bot",
  "csrf",
  "rce",
  "scanning",
];

const ALL_SEVERITIES: ThreatEvent["severity"][] = [
  "critical",
  "high",
  "medium",
  "low",
  "info",
];

interface Arc {
  from: { city: string; countryCode: string; lat: number; lng: number };
  to: { city: string; countryCode: string; lat: number; lng: number };
  type: ThreatEvent["type"];
  severity: ThreatEvent["severity"];
}

// GET /api/threats/map
// Returns the static GEO_NODES plus a fresh batch of attack arcs between nodes.
export async function GET() {
  try {
    const nodes: GeoNode[] = GEO_NODES;

    // Build a few arcs: source node -> a different target node
    const arcCount = 6 + Math.floor(Math.random() * 4);
    const arcs: Arc[] = Array.from({ length: arcCount }, () => {
      const from = nodes[Math.floor(Math.random() * nodes.length)];
      let to = nodes[Math.floor(Math.random() * nodes.length)];
      while (to && to.city === from.city) {
        to = nodes[Math.floor(Math.random() * nodes.length)];
      }
      return {
        from: {
          city: from.city,
          countryCode: from.countryCode,
          lat: from.lat,
          lng: from.lng,
        },
        to: {
          city: to.city,
          countryCode: to.countryCode,
          lat: to.lat,
          lng: to.lng,
        },
        type: ALL_TYPES[Math.floor(Math.random() * ALL_TYPES.length)],
        severity:
          ALL_SEVERITIES[Math.floor(Math.random() * ALL_SEVERITIES.length)],
      };
    });

    return NextResponse.json(
      { nodes, arcs },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (err) {
    console.error("[/api/threats/map] error", err);
    return NextResponse.json(
      { error: "Failed to build threat map", nodes: [], arcs: [] },
      { status: 500 }
    );
  }
}
