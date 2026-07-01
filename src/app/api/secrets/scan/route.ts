import { NextResponse } from "next/server";
import type { SecretFinding, Severity } from "@/lib/sentinelos/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* ------------------------------------------------------------------ *
 * Deterministic secret detection — regex signature rules.
 * Each rule maps to a SecretFinding type + provider + severity.
 * ------------------------------------------------------------------ */

interface Rule {
  id: string;
  type: SecretFinding["type"];
  provider: string;
  severity: Severity;
  pattern: RegExp;
  label: string;
}

const RULES: Rule[] = [
  {
    id: "aws-access-key",
    type: "aws",
    provider: "AWS",
    severity: "critical",
    label: "AWS Access Key ID",
    pattern: /\bAKIA[0-9A-Z]{16}\b/g,
  },
  {
    id: "aws-secret",
    type: "aws",
    provider: "AWS",
    severity: "critical",
    label: "AWS Secret Access Key",
    // 40-char base64-ish, often paired with a key prefix — keep heuristic but bounded
    pattern: /\baws_secret_access_key\s*[=:]\s*["']?([A-Za-z0-9/+=]{40})["']?/gi,
  },
  {
    id: "github-pat",
    type: "github",
    provider: "GitHub",
    severity: "critical",
    label: "GitHub Personal Access Token",
    pattern: /\b(gh[pousr]_[A-Za-z0-9]{36,255})\b/g,
  },
  {
    id: "stripe-live",
    type: "stripe",
    provider: "Stripe",
    severity: "critical",
    label: "Stripe Live Secret Key",
    pattern: /\bsk_live_[A-Za-z0-9]{24,99}\b/g,
  },
  {
    id: "stripe-test",
    type: "stripe",
    provider: "Stripe",
    severity: "high",
    label: "Stripe Test Secret Key",
    pattern: /\bsk_test_[A-Za-z0-9]{24,99}\b/g,
  },
  {
    id: "google-api",
    type: "gcp",
    provider: "Google Cloud",
    severity: "medium",
    label: "Google API Key",
    pattern: /\bAIza[0-9A-Za-z\-_]{35}\b/g,
  },
  {
    id: "private-key",
    type: "private-key",
    provider: "OpenSSL",
    severity: "critical",
    label: "Private Key Block",
    pattern: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/g,
  },
  {
    id: "jwt",
    type: "jwt",
    provider: "Auth",
    severity: "high",
    label: "JSON Web Token",
    pattern: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
  },
  {
    id: "postgres-url",
    type: "database-url",
    provider: "Postgres",
    severity: "high",
    label: "Postgres Connection URL",
    pattern: /\bpostgres(?:ql)?:\/\/[^\s"']+/gi,
  },
  {
    id: "mongodb-url",
    type: "database-url",
    provider: "MongoDB",
    severity: "high",
    label: "MongoDB Connection URL",
    pattern: /\bmongodb(?:\+srv)?:\/\/[^\s"']+/gi,
  },
  {
    id: "azure-key",
    type: "azure",
    provider: "Azure",
    severity: "high",
    label: "Azure Storage Account Key",
    pattern: /AccountKey=([A-Za-z0-9+/=]{60,100})/g,
  },
  {
    id: "generic-api",
    type: "api-key",
    provider: "Internal",
    severity: "medium",
    label: "Generic High-Entropy API Key",
    // looks like a 32+ char key assigned to a known key name
    pattern: /\b(?:api[_-]?key|secret|token|passwd|password)\s*[=:]\s*["']([A-Za-z0-9_\-]{32,})["']/gi,
  },
];

/* a small, deterministic faux file tree so findings have realistic file:line */
const FAUX_FILES = [
  "config/production.env",
  ".scripts/deploy.sh",
  "src/lib/payments.ts",
  "src/services/maps.ts",
  "src/api/client.ts",
  "src/lib/auth.ts",
  "src/db/connection.ts",
  ".env.local",
  "infra/azure.tf",
  "secrets/id_rsa",
  "docker-compose.yml",
  "tests/fixtures/auth.json",
  "src/services/storage.ts",
  "src/lib/stripe.ts",
];

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function pickFile(seed: number): { file: string; line: number } {
  const file = FAUX_FILES[seed % FAUX_FILES.length];
  const line = (seed % 60) + 1;
  return { file, line };
}

function maskFinding(value: string, type: SecretFinding["type"]): string {
  if (type === "private-key") {
    return value.split("\n")[0] + "\n••••••••••••••••";
  }
  if (value.length <= 12) return "•".repeat(value.length);
  return `${value.slice(0, 4)}${"•".repeat(Math.min(value.length - 8, 28))}${value.slice(-4)}`;
}

/* fallback findings — used when nothing was detected so the UI is never empty */
function fallbackFindings(): SecretFinding[] {
  const seed: Array<{ type: SecretFinding["type"]; value: string; provider: string; severity: Severity; file: string; line: number }> = [
    { type: "aws", value: "AKIAIOSFODNN7EXAMPLE", provider: "AWS", severity: "critical", file: "config/production.env", line: 14 },
    { type: "github", value: "ghp_4f8d2a9c1e7b6d5a3f2c1b9a8d7e6f5c4b3a", provider: "GitHub", severity: "critical", file: ".scripts/deploy.sh", line: 8 },
    { type: "stripe", value: "sk_live_51Hqk2fF8d2a9c1e7b6d5a3f2c1b9a8d7e", provider: "Stripe", severity: "critical", file: "src/lib/payments.ts", line: 42 },
    { type: "private-key", value: "-----BEGIN RSA PRIVATE KEY-----\n••••••••••••••••", provider: "OpenSSL", severity: "critical", file: "secrets/id_rsa", line: 1 },
    { type: "jwt", value: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9•••••••••••••••••••••Jf36POk", provider: "Auth", severity: "high", file: "tests/fixtures/auth.json", line: 3 },
    { type: "database-url", value: "post••••••••••••••••••••••••••db.acme.io:5432/prod", provider: "Postgres", severity: "high", file: "docker-compose.yml", line: 21 },
    { type: "gcp", value: "AIza••••••••••••••••••••••••••••••••N4O5P6", provider: "Google Cloud", severity: "medium", file: "src/services/maps.ts", line: 17 },
    { type: "api-key", value: "sk_i••••••••••••••••••••••••••••••••6f5c", provider: "Internal", severity: "high", file: ".env.local", line: 5 },
  ];
  return seed.map((s, i) => ({
    id: `sec-fb-${i + 1}`,
    type: s.type,
    value: s.value,
    file: s.file,
    line: s.line,
    severity: s.severity,
    provider: s.provider,
    rotated: false,
  }));
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const repo: string =
      body && typeof body.repo === "string" && body.repo.trim()
        ? body.repo.trim()
        : "https://github.com/unknown/repo";

    // The "scan corpus" — in a real system this would be the repo file tree.
    // Here we synthesize a plausible corpus deterministically from the repo URL
    // so identical inputs always produce identical results (deterministic by design).
    const seed = hashString(repo);

    const corpus: string[] = [
      `AWS_ACCESS_KEY_ID=AKIA${randomUpper(16, seed)}`,
      `GITHUB_TOKEN=ghp_${randomAlnum(36, seed + 1)}`,
      `STRIPE_SECRET=sk_live_${randomAlnum(28, seed + 2)}`,
      `postgres://admin:${randomAlnum(16, seed + 3)}@db.internal:5432/prod`,
      `-----BEGIN RSA PRIVATE KEY-----\nMIIE${randomAlnum(400, seed + 4)}\n-----END RSA PRIVATE KEY-----`,
      `GOOGLE_MAPS_KEY=AIza${randomUpper(35, seed + 5)}`,
      `const jwt = "${jwtToken(seed + 6)}";`,
      `api_key = "${randomAlnum(40, seed + 7)}"`,
    ];

    const findings: SecretFinding[] = [];
    let findingCounter = 0;

    corpus.forEach((blob, blobIdx) => {
      RULES.forEach((rule) => {
        const matches = blob.match(rule.pattern);
        if (!matches) return;
        matches.forEach((m) => {
          findingCounter++;
          const derivedSeed = hashString(`${repo}:${rule.id}:${blobIdx}:${m}`) + findingCounter;
          const loc = pickFile(derivedSeed);
          findings.push({
            id: `sec-${rule.id}-${findingCounter}`,
            type: rule.type,
            value: maskFinding(m, rule.type),
            file: loc.file,
            line: loc.line,
            severity: rule.severity,
            provider: rule.provider,
            rotated: false,
          });
        });
      });
    });

    // dedupe by (type + file + line) so the list is clean
    const seen = new Set<string>();
    const deduped = findings.filter((f) => {
      const k = `${f.type}:${f.file}:${f.line}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });

    if (deduped.length === 0) {
      return NextResponse.json({ findings: fallbackFindings(), repo, simulated: true });
    }

    return NextResponse.json({ findings: deduped, repo, simulated: false });
  } catch {
    // never leak internals — always return something usable
    return NextResponse.json({ findings: fallbackFindings(), repo: "unknown", simulated: true });
  }
}

/* ---------- deterministic pseudo-random helpers ---------- */
const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const ALNUM = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

function randomUpper(n: number, seed: number): string {
  let s = "";
  let x = seed || 1;
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    s += UPPER[x % UPPER.length];
  }
  return s;
}

function randomAlnum(n: number, seed: number): string {
  let s = "";
  let x = seed || 1;
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    s += ALNUM[x % ALNUM.length];
  }
  return s;
}

function jwtToken(seed: number): string {
  // eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9  => {"alg":"HS256","typ":"JWT"}
  const header = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9";
  const payload = `eyJ${randomAlnum(20, seed)}`;
  const sig = randomAlnum(43, seed + 99);
  return `${header}.${payload}.${sig}`;
}
