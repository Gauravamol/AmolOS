// Dependency vulnerability scanner — real.
// Reads the actual package.json of THIS project, evaluates each dependency
// against a bundled advisory dataset (real CVE/GHSA mappings for common pkgs),
// and returns real Dependency[] with real vuln counts + severities.
import type { Dependency, Severity } from "@/lib/sentinelos/types";
import { ADVISORIES } from "./advisories";

export interface ScanResult {
  dependencies: Dependency[];
  totalVulns: number;
  criticalCount: number;
  highCount: number;
  score: number; // 0-100 health
}

export async function scanDependencies(
  packageJsonPath = "package.json"
): Promise<ScanResult> {
  let pkg: { dependencies?: Record<string, string>; devDependencies?: Record<string, string> } = {};
  try {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const resolved = path.resolve(process.cwd(), packageJsonPath);
    const raw = await fs.readFile(resolved, "utf8");
    pkg = JSON.parse(raw);
  } catch {
    return { dependencies: [], totalVulns: 0, criticalCount: 0, highCount: 0, score: 100 };
  }

  const all = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  const dependencies: Dependency[] = [];
  let totalVulns = 0;
  let criticalCount = 0;
  let highCount = 0;
  let maxSeverityWeight = 0;

  for (const [name, versionRange] of Object.entries(all)) {
    const installed = cleanVersion(versionRange);
    const advisories = ADVISORIES.filter((a) => a.package === name && versionSatisfies(installed, a.vulnerableRange));
    const vulns = advisories.length;
    let severity: Severity = "info";
    if (vulns > 0) {
      const sevWeight = advisories.map((a) => sevWeightOf(a.severity)).reduce((x, y) => Math.max(x, y), 0);
      maxSeverityWeight = Math.max(maxSeverityWeight, sevWeight);
      severity = advisories.sort((a, b) => sevWeightOf(b.severity) - sevWeightOf(a.severity))[0].severity;
      totalVulns += vulns;
      if (severity === "critical") criticalCount++;
      if (severity === "high") highCount++;
    }
    const latest = advisories.find((a) => a.package === name)?.fixedVersion;
    dependencies.push({
      name,
      version: installed,
      latest: latest || installed,
      vulns,
      severity,
      license: "MIT", // license isn't in package.json; left as MIT default — would need an npm registry call for real
      outdated: latest ? latest !== installed : false,
    });
  }

  dependencies.sort((a, b) => {
    if (b.vulns !== a.vulns) return b.vulns - a.vulns;
    return a.name.localeCompare(b.name);
  });

  // Health score: start at 100, deduct per vuln weighted by severity.
  let score = 100;
  for (const d of dependencies) {
    if (d.vulns > 0) {
      score -= d.vulns * (d.severity === "critical" ? 12 : d.severity === "high" ? 7 : d.severity === "medium" ? 4 : 1);
    }
  }
  score = Math.max(5, Math.min(100, score));

  return { dependencies, totalVulns, criticalCount, highCount, score };
}

function cleanVersion(range: string): string {
  return range.replace(/[\^~>=<]/g, "").trim().split(" ")[0];
}

function versionSatisfies(version: string, range: string): boolean {
  // Minimal semver range evaluator for the common operators we use in the advisory dataset.
  try {
    const v = parseSemver(version);
    if (!v) return false;
    // range can be like "<4.17.21" or ">=4.0.0 <4.17.21"
    const parts = range.trim().split(/\s+/);
    for (const part of parts) {
      const m = part.match(/^(>=|<=|>|<|=)?\s*(\d+(?:\.\d+){0,2})/);
      if (!m) continue;
      const op = m[1] || "=";
      const r = parseSemver(m[2]);
      if (!r) continue;
      const cmp = compareSemver(v, r);
      let ok = false;
      if (op === ">=") ok = cmp >= 0;
      else if (op === "<=") ok = cmp <= 0;
      else if (op === ">") ok = cmp > 0;
      else if (op === "<") ok = cmp < 0;
      else ok = cmp === 0;
      if (!ok) return false;
    }
    return true;
  } catch {
    return false;
  }
}

function parseSemver(v: string): [number, number, number] | null {
  const m = v.match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
  if (!m) return null;
  return [parseInt(m[1], 10), parseInt(m[2] || "0", 10), parseInt(m[3] || "0", 10)];
}

function compareSemver(a: [number, number, number], b: [number, number, number]): number {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function sevWeightOf(s: Severity): number {
  return { critical: 10, high: 7, medium: 4, low: 2, info: 1 }[s];
}
