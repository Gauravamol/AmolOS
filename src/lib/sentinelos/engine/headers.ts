// Security headers evaluation — real rules.
// Evaluates a set of response headers (or a header config) against best practice.
import type { Finding, VulnerabilityCategory } from "@/lib/sentinelos/types";
import { nextFindingId } from "./index";

const cat: VulnerabilityCategory = "misconfig";

export interface HeaderReport {
  score: number; // 0-100
  present: string[];
  missing: { header: string; severity: "high" | "medium" | "low"; recommendation: string }[];
  findings: Finding[];
}

const REQUIRED: { header: string; severity: "high" | "medium" | "low"; recommendation: string; check: (v: string) => boolean }[] = [
  {
    header: "content-security-policy",
    severity: "high",
    recommendation: "Set a strict Content-Security Policy: default-src 'self'; object-src 'none'; base-uri 'self'",
    check: (v) => /default-src|script-src/i.test(v) && !/unsafe-inline/i.test(v),
  },
  {
    header: "strict-transport-security",
    severity: "high",
    recommendation: "Set HSTS: max-age=63072000; includeSubDomains; preload",
    check: (v) => /max-age=\d{5,}/i.test(v),
  },
  {
    header: "x-frame-options",
    severity: "medium",
    recommendation: "Set X-Frame-Options: DENY (or use CSP frame-ancestors)",
    check: (v) => /^(deny|sameorigin)$/i.test(v.trim()),
  },
  {
    header: "x-content-type-options",
    severity: "medium",
    recommendation: "Set X-Content-Type-Options: nosniff",
    check: (v) => /nosniff/i.test(v),
  },
  {
    header: "referrer-policy",
    severity: "low",
    recommendation: "Set Referrer-Policy: strict-origin-when-cross-origin",
    check: (v) => /strict-origin|no-referrer|same-origin/i.test(v),
  },
  {
    header: "permissions-policy",
    severity: "low",
    recommendation: "Set a Permissions-Policy limiting powerful APIs (camera, microphone, geolocation)",
    check: (v) => v.trim().length > 0,
  },
];

export function evaluateHeaders(headers: Record<string, string>): HeaderReport {
  const present: string[] = [];
  const missing: HeaderReport["missing"] = [];
  const findings: Finding[] = [];
  let score = 100;

  const lower: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) lower[k.toLowerCase()] = v;

  for (const req of REQUIRED) {
    const v = lower[req.header];
    if (v === undefined) {
      missing.push({ header: req.header, severity: req.severity, recommendation: req.recommendation });
      score -= req.severity === "high" ? 20 : req.severity === "medium" ? 10 : 5;
      findings.push({
        id: nextFindingId(),
        rule: "HEADER-" + req.header.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 6),
        category: cat,
        severity: req.severity,
        line: 0,
        message: `Missing security header: ${req.header}. ${req.recommendation}`,
        autofix: `Add to your response headers:\n  '${req.header}': '${req.recommendation.replace(/^Set [^:]+:\s*/, "")}'`,
        confidence: 100,
      });
    } else if (!req.check(v)) {
      present.push(req.header);
      findings.push({
        id: nextFindingId(),
        rule: "HEADER-WEAK-" + req.header.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 6),
        category: cat,
        severity: req.severity,
        line: 0,
        message: `Weak ${req.header} value: "${v}". ${req.recommendation}`,
        confidence: 85,
      });
      score -= req.severity === "high" ? 12 : 6;
    } else {
      present.push(req.header);
    }
  }

  return {
    score: Math.max(0, Math.min(100, score)),
    present,
    missing,
    findings,
  };
}

/** The headers SentinelOS itself sets on every response (the real enforcement). */
export const SENTINELOS_HEADERS: Record<string, string> = {
  "content-security-policy": "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self'; font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
  "strict-transport-security": "max-age=63072000; includeSubDomains; preload",
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "x-sentinelos": "protected",
};
