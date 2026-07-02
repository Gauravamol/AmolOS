// AmolOS Finding Intelligence Layer — Section 6.
// Every finding has: Evidence, Source, Timestamp, Status, Owner.
// No orphan findings. No unexplained findings.
//
// This module is the single API for creating findings with evidence.
// The scan engines (code review, secret scan, dependency scan, AST) all call
// `createFindingWithEvidence()` — there is no other path to create a finding.

import { db } from "@/lib/db";
import { createHash } from "node:crypto";

export interface CreateFindingInput {
  organizationId: string;
  projectId: string;
  // Finding fields
  type: "vulnerability" | "secret";
  title: string;
  category: string; // sqli | xss | ssrf | rce | path-traversal | crypto | secret-leak | insecure-dep | misconfig | auth
  severity: string; // critical | high | medium | low | info
  cvss?: number;
  file?: string;
  line?: number;
  cwe?: string;
  rule?: string;
  confidence?: number;
  // Secret-specific
  secretType?: string;
  secretProvider?: string;
  secretValue?: string; // masked
  secretRawHash?: string;
  // Evidence (REQUIRED — no orphan findings)
  evidence: {
    sourceType: "scan" | "webhook" | "advisory" | "manual" | "ast";
    sourceId?: string; // scan id / webhook event id / advisory id
    sourceLabel: string; // human-readable
    content: string; // the actual code snippet / payload / advisory text
  };
  // Optional advisory match (for dependency findings)
  advisoryMatch?: {
    advisoryId?: string;
    advisoryCveId?: string;
    advisoryGhsaId?: string;
    package: string;
    installedVersion: string;
    vulnerableRange: string;
    fixedVersion?: string;
    source?: string;
  };
}

export interface CreatedFinding {
  id: string;
  type: "vulnerability" | "secret";
  status: string;
  evidenceId: string;
  isDuplicate: boolean;
}

/**
 * Create a finding WITH evidence. The only sanctioned path to create findings.
 * - Deduplicates by (projectId, rule, file, line) for vulns, by rawHash for secrets.
 * - Always creates a FindingEvidence row — no orphan findings.
 * - For duplicates, still records new evidence (a finding can have multiple evidence sources).
 * - Emits an EventQueue entry (finding.created) for the SOC event stream.
 */
export async function createFindingWithEvidence(input: CreateFindingInput): Promise<CreatedFinding> {
  const { organizationId, projectId, type, evidence, advisoryMatch } = input;

  // Dedup key
  let existing: { id: string; status: string } | null = null;
  if (type === "vulnerability") {
    existing = await db.vulnerability.findFirst({
      where: { projectId, rule: input.rule || undefined, file: input.file || undefined, line: input.line || undefined },
      select: { id: true, status: true },
    });
  } else if (type === "secret" && input.secretRawHash) {
    existing = await db.secretFinding.findFirst({
      where: { rawHash: input.secretRawHash, organizationId },
      select: { id: true, status: true },
    });
  }

  let findingId: string;
  let status: string;
  let isDuplicate = false;

  if (existing) {
    // Duplicate — don't create a new finding, but add new evidence
    findingId = existing.id;
    status = existing.status;
    isDuplicate = true;
  } else {
    // Create the finding
    if (type === "vulnerability") {
      const f = await db.vulnerability.create({
        data: {
          projectId,
          title: input.title,
          category: input.category,
          severity: input.severity,
          cvss: input.cvss || 0,
          status: "open",
          file: input.file,
          line: input.line,
          cwe: input.cwe,
          rule: input.rule,
          confidence: input.confidence || 100,
        },
      });
      findingId = f.id;
      status = "open";
    } else {
      const f = await db.secretFinding.create({
        data: {
          organizationId,
          projectId,
          type: input.secretType || "api-key",
          provider: input.secretProvider || "Generic",
          value: input.secretValue || "",
          rawHash: input.secretRawHash,
          file: input.file || "",
          line: input.line || 0,
          severity: input.severity,
          rule: input.rule || "SECRET",
          rotated: false,
        },
      });
      findingId = f.id;
      status = "open";
    }
  }

  // ALWAYS create evidence (even for duplicates — a finding can be detected by multiple scans)
  const evidenceRow = await db.findingEvidence.create({
    data: {
      findingType: type,
      findingId,
      sourceType: evidence.sourceType,
      sourceId: evidence.sourceId,
      sourceLabel: evidence.sourceLabel,
      content: evidence.content.slice(0, 5000),
    },
  });

  // Advisory match (for dependency findings)
  if (advisoryMatch && type === "vulnerability" && !isDuplicate) {
    await db.advisoryMatch.create({
      data: {
        findingId,
        advisoryId: advisoryMatch.advisoryId,
        advisoryCveId: advisoryMatch.advisoryCveId,
        advisoryGhsaId: advisoryMatch.advisoryGhsaId,
        package: advisoryMatch.package,
        installedVersion: advisoryMatch.installedVersion,
        vulnerableRange: advisoryMatch.vulnerableRange,
        fixedVersion: advisoryMatch.fixedVersion,
        source: advisoryMatch.source || "ghsa",
      },
    });
  }

  // Emit event for the SOC stream
  await db.eventQueue.create({
    data: {
      type: "finding.created",
      payload: JSON.stringify({
        findingId,
        findingType: type,
        title: input.title,
        severity: input.severity,
        category: input.category,
        projectId,
        organizationId,
        isDuplicate,
      }),
    },
  });

  return { id: findingId, type, status, evidenceId: evidenceRow.id, isDuplicate };
}

/**
 * Get the full intelligence picture for a finding: the finding + all evidence + transition history.
 */
export async function getFindingIntelligence(findingType: "vulnerability" | "secret", findingId: string) {
  const [finding, evidence, transitions] = await Promise.all([
    findingType === "vulnerability"
      ? db.vulnerability.findUnique({ where: { id: findingId }, include: { project: true } })
      : db.secretFinding.findUnique({ where: { id: findingId }, include: { project: true } }),
    db.findingEvidence.findMany({ where: { findingType, findingId }, orderBy: { timestamp: "desc" } }),
    db.findingTransition.findMany({ where: { findingType, findingId }, orderBy: { createdAt: "desc" } }),
  ]);

  if (!finding) return null;

  // Advisory match (vulns only)
  const advisoryMatch = findingType === "vulnerability"
    ? await db.advisoryMatch.findFirst({ where: { findingId } })
    : null;

  return {
    finding,
    evidence,
    transitions,
    advisoryMatch,
    // Remediation guidance based on category
    remediation: getRemediation(findingType, (finding as any).category, (finding as any).rule),
  };
}

function getRemediation(type: string, category: string, rule: string | null): string {
  const remediations: Record<string, string> = {
    sqli: "Use parameterized queries / prepared statements. Never interpolate user input into SQL strings.",
    xss: "Use textContent instead of innerHTML, or sanitize HTML with DOMPurify before insertion.",
    ssrf: "Validate the URL host against an allowlist. Block private IP ranges (10.x, 172.16-31.x, 192.168.x, 127.x, 169.254.x).",
    rce: "Never pass user input to a shell. Use execFile with argument arrays. Validate and sanitize all inputs.",
    "path-traversal": "Resolve the path and verify it starts with the allowed root directory. Reject ../ sequences.",
    crypto: "Use bcrypt/argon2 for passwords, crypto.randomBytes for tokens, SHA-256+ for integrity. Never use Math.random for security.",
    "secret-leak": "Rotate the exposed credential immediately. Move secrets to environment variables or a secrets manager. Add the secret hash to a pre-commit hook blocklist.",
    "insecure-dep": "Upgrade the package to the fixed version listed in the advisory. Run npm audit / pip-audit to verify.",
    misconfig: "Apply the recommended security header configuration. See the Security SDK module for the exact header values.",
    auth: "Enforce MFA, use constant-time password comparison with bcrypt, regenerate sessions after login.",
  };
  return remediations[category] || "Review the finding and apply the appropriate security fix. See the evidence for the exact source location.";
}
