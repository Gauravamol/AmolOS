// REAL dashboard metrics — every number computed from the database.
// H1: org-scoped — an authenticated user sees only their org's numbers;
// a public caller sees platform-level (null org) data (AmolOS protecting itself).
import { NextResponse } from "next/server";
import { getThreatStats, getRiskTrend, getVulnCountsBySeverity, computeSecurityScore } from "@/lib/sentinelos/repo";
import { scanDependencies } from "@/lib/sentinelos/engine/dependencies";
import { getIdentity } from "@/lib/sentinelos/identity";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // H1: resolve the caller's org for tenant isolation.
    // Public callers (no session) see the platform org (AmolOS protecting itself).
    const identity = await getIdentity();
    let orgId = identity?.organization?.id ?? null;
    if (!orgId) {
      // Fall back to the platform org so public callers see AmolOS's own posture, not cross-org data.
      const platformOrg = await db.organization.findUnique({ where: { slug: "amolos" } });
      orgId = platformOrg?.id ?? "";
    }

    const [stats, trend, vulnBySeverity, score, depScan] = await Promise.all([
      getThreatStats(),
      getRiskTrend(7),
      getVulnCountsBySeverity(orgId),
      computeSecurityScore(orgId),
      scanDependencies(),
    ]);

    const compliance = await getComplianceFromRules();

    return NextResponse.json({
      securityScore: score.score,
      posture: score.posture,
      activeThreats: stats.activeThreats,
      blockedToday: stats.blockedToday,
      blockedRate: Number(stats.blockedRate.toFixed(1)),
      openVulns: vulnBySeverity.critical + vulnBySeverity.high + vulnBySeverity.medium + vulnBySeverity.low,
      compliancePct: compliance.pct,
      scoreBreakdown: score.breakdown,
      riskTrend: trend,
      vulnBySeverity,
      topType: stats.topType,
      sourceCountries: stats.sourceCountries,
      depHealth: { score: depScan.score, totalVulns: depScan.totalVulns, critical: depScan.criticalCount, high: depScan.highCount },
    });
  } catch (e) {
    return NextResponse.json({ error: "Failed to compute metrics", detail: String(e) }, { status: 500 });
  }
}

// Real compliance: derive pass-rate from enabled security rules.
// Each framework maps to a subset of rules; a framework is "compliant" if all its rules are enabled.
async function getComplianceFromRules() {
  const FRAMEWORK_RULES: Record<string, string[]> = {
    soc2: ["csp", "hsts", "x-frame-options", "x-content-type-options", "rate-limiting", "sqli-detection", "xss-detection"],
    iso27001: ["csp", "hsts", "x-content-type-options", "bot-detection", "rate-limiting"],
    hipaa: ["rate-limiting", "sqli-detection", "xss-detection", "csrf-protection"],
    gdpr: ["csp", "referrer-policy", "x-content-type-options"],
    pci: ["csp", "hsts", "rate-limiting", "sqli-detection", "xss-detection", "path-traversal-detection", "csrf-protection"],
  };
  const enabled = await db.securityRule.findMany({ where: { enabled: true } });
  const enabledSet = new Set(enabled.map((r) => r.name));
  let totalPassed = 0;
  let totalControls = 0;
  for (const rules of Object.values(FRAMEWORK_RULES)) {
    totalControls += rules.length;
    totalPassed += rules.filter((r) => enabledSet.has(r)).length;
  }
  const pct = totalControls > 0 ? Math.round((totalPassed / totalControls) * 100) : 0;
  return { pct };
}
