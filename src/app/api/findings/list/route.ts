// REAL open findings list — drives the SOC "Open Findings Queue".
// Returns the actual open vulnerabilities + un-rotated secret findings from
// the DB so analysts can triage them through the POST /api/findings lifecycle.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SEVERITY_RANK: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  info: 4,
};

// Vulnerability statuses that are NOT "closed" (still need analyst attention).
const OPEN_VULN_STATUSES = ["open", "triaging", "patching", "accepted"];

export interface FindingListItem {
  id: string;
  findingType: "vulnerability" | "secret";
  title: string;
  severity: string;
  status: string;
  category?: string;
  location?: string;
  provider?: string;
  cvss?: number;
  detectedAt: number; // ms epoch
}

export async function GET() {
  try {
    const [vulns, secrets] = await Promise.all([
      db.vulnerability.findMany({
        where: { status: { in: OPEN_VULN_STATUSES } },
        orderBy: { detectedAt: "desc" },
        take: 50,
      }),
      db.secretFinding.findMany({
        where: { rotated: false },
        orderBy: { detectedAt: "desc" },
        take: 25,
      }),
    ]);

    const items: FindingListItem[] = [
      ...vulns.map<FindingListItem>((v) => ({
        id: v.id,
        findingType: "vulnerability" as const,
        title: v.title,
        severity: v.severity,
        status: v.status,
        category: v.category,
        cvss: v.cvss,
        location: v.file ? `${v.file}${v.line ? `:${v.line}` : ""}` : undefined,
        detectedAt:
          v.detectedAt instanceof Date
            ? v.detectedAt.getTime()
            : Number(v.detectedAt) || Date.now(),
      })),
      ...secrets.map<FindingListItem>((s) => ({
        id: s.id,
        findingType: "secret" as const,
        title: `${s.type.replace(/-/g, " ")} · ${s.provider}`,
        severity: s.severity,
        status: "open",
        provider: s.provider,
        location: `${s.file}:${s.line}`,
        detectedAt:
          s.detectedAt instanceof Date
            ? s.detectedAt.getTime()
            : Number(s.detectedAt) || Date.now(),
      })),
    ];

    // Sort: critical first, then by recency
    items.sort((a, b) => {
      const ra = SEVERITY_RANK[a.severity] ?? 5;
      const rb = SEVERITY_RANK[b.severity] ?? 5;
      if (ra !== rb) return ra - rb;
      return b.detectedAt - a.detectedAt;
    });

    return NextResponse.json({ items: items.slice(0, 40) });
  } catch (e) {
    return NextResponse.json({ items: [], error: String(e) }, { status: 500 });
  }
}
