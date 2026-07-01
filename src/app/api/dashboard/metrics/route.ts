import { NextResponse } from "next/server";
import {
  VULNERABILITIES,
  DEPENDENCIES,
  COMPLIANCE,
} from "@/lib/sentinelos/data";
import type { Severity, AttackTrend } from "@/lib/sentinelos/types";

export const dynamic = "force-dynamic";

interface DashboardMetrics {
  securityScore: number;
  posture: string;
  activeThreats: number;
  blockedToday: number;
  openVulns: number;
  compliancePct: number;
  scoreBreakdown: { label: string; score: number }[];
  vulnBySeverity: Record<Severity, number>;
  riskTrend: AttackTrend[];
  generatedAt: string;
}

function buildRiskTrend(): AttackTrend[] {
  // 7 daily buckets ending today
  const now = Date.now();
  const base = [
    { blocked: 14200, allowed: 820, critical: 38 },
    { blocked: 15890, allowed: 760, critical: 41 },
    { blocked: 12450, allowed: 940, critical: 29 },
    { blocked: 18730, allowed: 1120, critical: 52 },
    { blocked: 16980, allowed: 690, critical: 34 },
    { blocked: 20110, allowed: 850, critical: 47 },
    { blocked: 19440, allowed: 770, critical: 39 },
  ];
  return base.map((b, i) => {
    const d = new Date(now - (6 - i) * 24 * 60 * 60 * 1000);
    return {
      t: d.toISOString(),
      blocked: b.blocked,
      allowed: b.allowed,
      critical: b.critical,
    };
  });
}

function computeVulnBySeverity(): Record<Severity, number> {
  const tally: Record<Severity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };
  for (const v of VULNERABILITIES) {
    if (v.status === "resolved") continue;
    tally[v.severity] += 1;
  }
  return tally;
}

export async function GET() {
  try {
    const openVulns = VULNERABILITIES.filter(
      (v) => v.status !== "resolved"
    ).length;

    const totalControls = COMPLIANCE.reduce((s, f) => s + f.controls, 0);
    const passedControls = COMPLIANCE.reduce((s, f) => s + f.passed, 0);
    const compliancePct = Math.round((passedControls / totalControls) * 100);

    const metrics: DashboardMetrics = {
      securityScore: 87,
      posture: "A+",
      activeThreats: 12,
      blockedToday: 184_320,
      openVulns,
      compliancePct,
      scoreBreakdown: [
        { label: "Injection Defense", score: 92 },
        { label: "Auth & Session", score: 88 },
        { label: "Headers & Transport", score: 95 },
        { label: "Dependencies", score: 74 },
        { label: "Secrets", score: 90 },
        { label: "Compliance", score: 92 },
      ],
      vulnBySeverity: computeVulnBySeverity(),
      riskTrend: buildRiskTrend(),
      generatedAt: new Date().toISOString(),
    };

    return NextResponse.json(metrics, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Failed to compute dashboard metrics",
        detail: err instanceof Error ? err.message : "unknown",
      },
      { status: 500 }
    );
  }
}
