// Secret detection — real, deterministic regex rules for credential leakage.
// Each rule targets a real provider's secret format with a validation heuristic.
import type { Finding, VulnerabilityCategory, Severity } from "@/lib/sentinelos/types";
import { lineOf, snippet, nextFindingId } from "./index";

const cat: VulnerabilityCategory = "secret-leak";

export interface SecretHit {
  rule: string;
  type: "aws" | "gcp" | "azure" | "github" | "stripe" | "private-key" | "jwt" | "database-url" | "api-key" | "token";
  provider: string;
  value: string; // the actual matched secret (will be masked by the caller)
  line: number;
  severity: Severity;
  snippet?: string;
}

interface Rule {
  id: string;
  type: SecretHit["type"];
  provider: string;
  severity: Severity;
  pattern: RegExp;
}

// Ordered most-specific → least-specific.
const RULES: Rule[] = [
  // AWS Access Key ID (20 chars, uppercase, starts AKIA/ASIA/AGPA/AROA/AIDA/ANPA)
  { id: "SEC-AWS-KEY", type: "aws", provider: "AWS", severity: "critical", pattern: /\b((?:AKIA|ASIA|AGPA|AROA|AIDA|ANPA)[A-Z0-9]{16})\b/g },
  // AWS Secret Access Key (40 base64-ish) — only flag if preceded by an assignment
  { id: "SEC-AWS-SECRET", type: "aws", provider: "AWS", severity: "critical", pattern: /(?:aws[_-]?secret[_-]?access[_-]?key|secret[_-]?key)\s*[:=]\s*['"]?([A-Za-z0-9/+=]{40})['"]?/gi },
  // GitHub PATs (classic + fine-grained + OAuth + app)
  { id: "SEC-GITHUB-PAT", type: "github", provider: "GitHub", severity: "critical", pattern: /\b(ghp_[A-Za-z0-9]{36}|gho_[A-Za-z0-9]{36}|ghu_[A-Za-z0-9]{36}|ghs_[A-Za-z0-9]{36}|ghr_[A-Za-z0-9]{76}|github_pat_[A-Za-z0-9_]{82})\b/g },
  // Stripe live + test keys
  { id: "SEC-STRIPE", type: "stripe", provider: "Stripe", severity: "critical", pattern: /\b(sk_live_[A-Za-z0-9]{24,}|sk_test_[A-Za-z0-9]{24,}|rk_live_[A-Za-z0-9]{24,})\b/g },
  // Google API key
  { id: "SEC-GOOGLE-API", type: "gcp", provider: "Google Cloud", severity: "high", pattern: /\b(AIza[0-9A-Za-z_\-]{35})\b/g },
  // Google OAuth client secret
  { id: "SEC-GOOGLE-OAUTH", type: "gcp", provider: "Google OAuth", severity: "high", pattern: /\b(GOCSPX-[A-Za-z0-9_\-]{20,})\b/g },
  // Azure
  { id: "SEC-AZURE", type: "azure", provider: "Azure", severity: "high", pattern: /\b([A-Za-z0-9_\-]{3,}:[A-Za-z0-9_\-]{3,}:[A-Za-z0-9_\-]{30,})\b/g },
  // Slack token
  { id: "SEC-SLACK", type: "token", provider: "Slack", severity: "high", pattern: /\b(xox[baprs]-[A-Za-z0-9-]{10,})\b/g },
  // Generic high-entropy API key assignment: api_key/sk-/key- followed by 20+ chars
  { id: "SEC-API-KEY", type: "api-key", provider: "Generic API Key", severity: "high", pattern: /(?:api[_-]?key|apikey)\s*[:=]\s*['"]([A-Za-z0-9_\-]{24,})['"]/gi },
  { id: "SEC-API-SK", type: "api-key", provider: "Generic Secret (sk-)", severity: "high", pattern: /\b(sk-[A-Za-z0-9]{20,})\b/g },
  // Private keys (PEM)
  { id: "SEC-PRIVATE-KEY", type: "private-key", provider: "Private Key (PEM)", severity: "critical", pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/g },
  // JWT (three base64url segments)
  { id: "SEC-JWT", type: "jwt", provider: "JWT", severity: "medium", pattern: /\b(eyJ[A-Za-z0-9_\-]{8,}\.eyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,})\b/g },
  // Database connection URLs with credentials
  { id: "SEC-DB-URL", type: "database-url", provider: "Database URL", severity: "high", pattern: /\b((?:postgres|postgresql|mongodb(\+srv)?|mysql|redis|amqp):\/\/[^:\s]+:[^@\s]+@[^\s/]+)/g },
];

export function detectSecrets(code: string): Finding[] {
  return detectSecretsRaw(code).map((h) => ({
    id: h.rule + ":" + h.line,
    rule: h.rule,
    category: cat,
    severity: h.severity,
    line: h.line,
    message: `${h.provider} ${h.type} secret detected in source. Rotate the credential immediately and move it to a secrets manager.`,
    snippet: h.snippet,
    confidence: 90,
  }));
}

/** Returns raw secret hits (with the actual matched value) for masking + persistence. */
export function detectSecretsRaw(code: string): SecretHit[] {
  const hits: SecretHit[] = [];
  for (const rule of RULES) {
    rule.pattern.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = rule.pattern.exec(code)) !== null) {
      // the captured value: prefer group 1 if present, else the whole match
      const value = m[1] || m[0];
      const line = lineOf(code, m.index);
      hits.push({
        rule: rule.id,
        type: rule.type,
        provider: rule.provider,
        value,
        line,
        severity: rule.severity,
        snippet: snippet(code, m.index),
      });
    }
  }
  return hits;
}

/** Mask a secret for display: show first 4 + last 4, redact the middle. */
export function maskSecret(value: string): string {
  if (value.length <= 12) return value.slice(0, 2) + "•".repeat(value.length - 4) + value.slice(-2);
  return value.slice(0, 4) + "•".repeat(Math.min(28, value.length - 8)) + value.slice(-4);
}

/** sha-256 of a secret for dedup (used for rawHash). Pure sync via node:crypto. */
export function hashSecret(value: string): string {
  // Lazy import to avoid pulling node:crypto in edge; this file is server-only.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHash } = require("node:crypto") as typeof import("node:crypto");
  return createHash("sha256").update(value).digest("hex");
}
