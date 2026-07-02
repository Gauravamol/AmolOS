// Secret detection — real, deterministic regex rules for credential leakage.
//
// Phase 4 (§4) extends this beyond pure regex with:
//   1. Entropy analysis — Shannon entropy of the matched value flags
//      high-randomness strings (likely real secrets) and depresses
//      low-randomness strings (likely placeholders/examples).
//   2. Context validation — surrounding-line inspection bumps confidence
//      for credential assignments, .env files, and Authorization headers,
//      and depresses confidence for comments / test files / docstrings.
//   3. Fingerprinting — SHA-256 of the raw secret value (`rawHash`) for
//      cross-file dedup and rotation tracking.
//   4. Duplicate suppression — `dedupSecrets()` collapses identical secrets
//      (same rawHash) found in multiple files into one finding with
//      multiple evidence entries.
//
// The original regex rules (AWS, GitHub, Stripe, etc.) are preserved and
// extended with OpenAI key detection (`sk-proj-*` / `sk-*` 48+ chars) and
// enhanced database-URL detection.
import type { Finding, VulnerabilityCategory, Severity } from "@/lib/sentinelos/types";
import { lineOf, snippet, nextFindingId } from "./index";

const cat: VulnerabilityCategory = "secret-leak";

export interface SecretHit {
  rule: string;
  type: "aws" | "gcp" | "azure" | "github" | "stripe" | "private-key" | "jwt" | "database-url" | "api-key" | "token" | "openai";
  provider: string;
  value: string; // the actual matched secret (will be masked by the caller)
  line: number;
  severity: Severity;
  snippet?: string;
  // ---- Phase 4 extensions ----
  entropy: number;       // Shannon entropy of `value` (bits/char)
  context: string;       // human-readable description of the surrounding context
  rawHash: string;       // SHA-256 of `value` — used for dedup & rotation tracking
  confidence: number;    // 0-100 — combines rule baseline + entropy + context
  // File path / surrounding lines (populated by detectSecretsRaw when a
  // filePath is supplied — used by dedupSecrets to record evidence).
  file?: string;
  evidence?: string[];   // surrounding-line snippets from each file the secret appears in
}

interface Rule {
  id: string;
  type: SecretHit["type"];
  provider: string;
  severity: Severity;
  pattern: RegExp;
  baselineConfidence: number; // starting confidence before entropy/context adjustments
}

// Ordered most-specific → least-specific.
const RULES: Rule[] = [
  // AWS Access Key ID (20 chars, uppercase, starts AKIA/ASIA/AGPA/AROA/AIDA/ANPA)
  { id: "SEC-AWS-KEY", type: "aws", provider: "AWS", severity: "critical",
    pattern: /\b((?:AKIA|ASIA|AGPA|AROA|AIDA|ANPA)[A-Z0-9]{16})\b/g,
    baselineConfidence: 92 },
  // AWS Secret Access Key (40 base64-ish) — only flag if preceded by an assignment
  { id: "SEC-AWS-SECRET", type: "aws", provider: "AWS", severity: "critical",
    pattern: /(?:aws[_-]?secret[_-]?access[_-]?key|secret[_-]?key)\s*[:=]\s*['"]?([A-Za-z0-9/+=]{40})['"]?/gi,
    baselineConfidence: 90 },
  // GitHub PATs (classic + fine-grained + OAuth + app)
  { id: "SEC-GITHUB-PAT", type: "github", provider: "GitHub", severity: "critical",
    pattern: /\b(ghp_[A-Za-z0-9]{36}|gho_[A-Za-z0-9]{36}|ghu_[A-Za-z0-9]{36}|ghs_[A-Za-z0-9]{36}|ghr_[A-Za-z0-9]{76}|github_pat_[A-Za-z0-9_]{82})\b/g,
    baselineConfidence: 94 },
  // Stripe live + test keys
  { id: "SEC-STRIPE", type: "stripe", provider: "Stripe", severity: "critical",
    pattern: /\b(sk_live_[A-Za-z0-9]{24,}|sk_test_[A-Za-z0-9]{24,}|rk_live_[A-Za-z0-9]{24,})\b/g,
    baselineConfidence: 93 },
  // Google API key
  { id: "SEC-GOOGLE-API", type: "gcp", provider: "Google Cloud", severity: "high",
    pattern: /\b(AIza[0-9A-Za-z_\-]{35})\b/g,
    baselineConfidence: 85 },
  // Google OAuth client secret
  { id: "SEC-GOOGLE-OAUTH", type: "gcp", provider: "Google OAuth", severity: "high",
    pattern: /\b(GOCSPX-[A-Za-z0-9_\-]{20,})\b/g,
    baselineConfidence: 86 },
  // Azure
  { id: "SEC-AZURE", type: "azure", provider: "Azure", severity: "high",
    pattern: /\b([A-Za-z0-9_\-]{3,}:[A-Za-z0-9_\-]{3,}:[A-Za-z0-9_\-]{30,})\b/g,
    baselineConfidence: 70 },
  // Slack token
  { id: "SEC-SLACK", type: "token", provider: "Slack", severity: "high",
    pattern: /\b(xox[baprs]-[A-Za-z0-9-]{10,})\b/g,
    baselineConfidence: 88 },
  // OpenAI API keys — Phase 4 addition
  //   - New project keys:  sk-proj-ATW... (56+ chars after prefix, mixed)
  //   - Legacy user keys:  sk-... (48+ chars after prefix)
  { id: "SEC-OPENAI", type: "openai", provider: "OpenAI", severity: "critical",
    pattern: /\b(sk-proj-[A-Za-z0-9_\-]{40,}|sk-[A-Za-z0-9]{48,})\b/g,
    baselineConfidence: 92 },
  // Generic high-entropy API key assignment: api_key/sk-/key- followed by 20+ chars
  { id: "SEC-API-KEY", type: "api-key", provider: "Generic API Key", severity: "high",
    pattern: /(?:api[_-]?key|apikey)\s*[:=]\s*['"]([A-Za-z0-9_\-]{24,})['"]/gi,
    baselineConfidence: 78 },
  { id: "SEC-API-SK", type: "api-key", provider: "Generic Secret (sk-)", severity: "high",
    pattern: /\b(sk-[A-Za-z0-9]{20,47})\b/g,
    baselineConfidence: 70 },
  // Private keys (PEM) — multiline
  { id: "SEC-PRIVATE-KEY", type: "private-key", provider: "Private Key (PEM)", severity: "critical",
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/g,
    baselineConfidence: 96 },
  // JWT (three base64url segments)
  { id: "SEC-JWT", type: "jwt", provider: "JWT", severity: "medium",
    pattern: /\b(eyJ[A-Za-z0-9_\-]{8,}\.eyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,})\b/g,
    baselineConfidence: 65 },
  // Database connection URLs with credentials — enhanced for more schemes
  // (added: mssql, cockroach, cassandra, clickhouse, redshift, snowflake)
  { id: "SEC-DB-URL", type: "database-url", provider: "Database URL", severity: "high",
    pattern: /\b((?:postgres|postgresql|mongodb(\+srv)?|mysql|mssql|redis|amqp|amqps|cassandra|clickhouse|cockroach|redshift|snowflake):\/\/[^:\s]+:[^@\s]+@[^\s/]+)/gi,
    baselineConfidence: 86 },
];

export function detectSecrets(code: string): Finding[] {
  return detectSecretsRaw(code).map((h) => ({
    id: h.rule + ":" + h.line,
    rule: h.rule,
    category: cat,
    severity: h.severity,
    line: h.line,
    message: `${h.provider} ${h.type} secret detected in source (entropy=${h.entropy.toFixed(2)}, context: ${h.context}). Rotate the credential immediately and move it to a secrets manager.`,
    snippet: h.snippet,
    confidence: h.confidence,
  }));
}

/** Backwards-compatible signature: scan code with no file path.
  * Calls detectSecretsInFile with an empty path. */
export function detectSecretsRaw(code: string): SecretHit[];
export function detectSecretsRaw(code: string, filePath: string): SecretHit[];
export function detectSecretsRaw(code: string, filePath?: string): SecretHit[] {
  return detectSecretsInFile(code, filePath || "");
}

/** Returns raw secret hits with entropy, context, rawHash, and confidence
  * populated. The optional `filePath` is used for context validation (test
  * file detection, .env detection). */
export function detectSecretsInFile(code: string, filePath: string): SecretHit[] {
  const lines = code.split("\n");
  const hits: SecretHit[] = [];

  for (const rule of RULES) {
    rule.pattern.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = rule.pattern.exec(code)) !== null) {
      // The captured value: prefer group 1 if present, else the whole match.
      const value = m[1] || m[0];
      const line = lineOf(code, m.index);

      // Entropy: Shannon entropy of the captured value.
      const entropy = shannonEntropy(value);
      const encoding = detectEncoding(value);

      // Context validation: inspect the match line + ±2 lines + the raw value.
      const ctx = analyzeContext(lines, line, filePath, m.index, m[0].length, value);

      // Confidence: start from the rule baseline, adjust for entropy + context.
      const confidence = computeConfidence(rule, value, entropy, encoding, ctx);

      // Fingerprint: SHA-256 of the raw value (used for dedup + rotation tracking).
      const rawHash = hashSecret(value);

      hits.push({
        rule: rule.id,
        type: rule.type,
        provider: rule.provider,
        value,
        line,
        severity: rule.severity,
        snippet: snippet(code, m.index),
        entropy,
        context: ctx.summary,
        rawHash,
        confidence,
        file: filePath || undefined,
        evidence: ctx.evidence ? [ctx.evidence] : undefined,
      });

      // Avoid infinite loop on zero-width matches (defensive).
      if (m.index === rule.pattern.lastIndex) rule.pattern.lastIndex++;
    }
  }
  return hits;
}

// ---------- Phase 4 §4 — Entropy ----------

/** Shannon entropy in bits/character. Higher = more random = more likely a
 *  real secret. Lower = more likely a placeholder or example. */
export function shannonEntropy(s: string): number {
  if (!s) return 0;
  const freq = new Map<string, number>();
  for (const c of s) freq.set(c, (freq.get(c) || 0) + 1);
  let h = 0;
  const len = s.length;
  for (const count of freq.values()) {
    const p = count / len;
    h -= p * Math.log2(p);
  }
  return h;
}

/** Classify the encoding of a secret value to pick the right entropy threshold.
 *  - base64 (and base64url): 64 distinct chars → max entropy = 6 bits/char.
 *    Real secrets tend to be > 4.5 bits/char.
 *  - hex: 16 distinct chars → max entropy = 4 bits/char. Real secrets > 3.0.
 *  - other / mixed: default to the base64 threshold. */
export type SecretEncoding = "base64" | "hex" | "other";

export function detectEncoding(s: string): SecretEncoding {
  if (/^[0-9a-fA-F]+$/.test(s) && s.length >= 16) return "hex";
  if (/^[A-Za-z0-9+/=_-]+$/.test(s) && s.length >= 16) return "base64";
  return "other";
}

/** Entropy threshold above which a value is considered "high-entropy"
 *  (likely a real secret). Below this, entropy adjustments depress confidence. */
export function entropyThreshold(encoding: SecretEncoding): number {
  switch (encoding) {
    case "hex": return 3.0;
    case "base64": return 4.5;
    default: return 4.5;
  }
}

// ---------- Phase 4 §4 — Context validation ----------

export interface ContextResult {
  summary: string;          // human-readable, e.g. "credential assignment" / "inside comment"
  evidence?: string;        // the surrounding-line snippet
  boost: number;            // positive = increases confidence, negative = decreases
  isFalsePositive: boolean; // if true, suppress entirely
}

interface ContextSignals {
  inComment: boolean;
  inDocString: boolean;
  isTestFile: boolean;
  isExampleFile: boolean;
  isEnvFile: boolean;
  isEnvExampleFile: boolean;
  isAssignmentToCredential: boolean;
  isAuthorizationHeader: boolean;
  credentialVarName?: string;
}

const CREDENTIAL_VAR_RE = /\b(password|passwd|pwd|secret|api[_-]?key|apikey|access[_-]?key|secret[_-]?key|private[_-]?key|token|access[_-]?token|refresh[_-]?token|client[_-]?secret|auth[_-]?token|bearer)\s*[:=]/i;
const TEST_FILE_RE = /\.(test|spec)\.(js|jsx|ts|tsx|py|go|rb|java|php)$/i;
const EXAMPLE_FILE_RE = /(example|sample|demo|mock|fixture|stub|__mocks__)/i;
const ENV_FILE_RE = /^\.env(\..*)?$/i;
const ENV_EXAMPLE_RE = /^\.env\.(example|sample|template|dist)$/i;

/** Inspect ±2 lines around the match line + the file path to classify the
 *  surrounding context and decide whether to boost or depress confidence. */
export function analyzeContext(
  lines: string[],
  matchLine: number,
  filePath: string,
  matchOffset: number,
  matchLen: number,
  rawValue?: string,
): ContextResult {
  const fileName = filePath.split("/").pop() || filePath || "";

  // Build the surrounding window (±2 lines).
  const start = Math.max(0, matchLine - 3); // 0-indexed; matchLine is 1-indexed
  const end = Math.min(lines.length, matchLine + 2);
  const window = lines.slice(start, end);
  const evidence = window.join("\n");

  // ---- Detect signals ----
  const matchLineText = lines[matchLine - 1] || "";

  // Inside a comment?  Only the MATCH line counts (checking the line above
  // was too aggressive — it flagged real secrets that happened to follow a
  // commented-out example).
  const inLineComment = /^\s*(\/\/|#)/.test(matchLineText);
  const inBlockComment = isInsideBlockComment(lines, matchLine);
  const inComment = inLineComment || inBlockComment;

  // Docstring (Python): triple-quoted string carrying documentation.
  const inDocString = /"""|'''/.test(lines[matchLine - 2] || "") ||
                      /"""|'''/.test(lines[matchLine - 3] || "") ||
                      /^\s*"""|^\s*'''/.test(matchLineText);

  // File-path-based signals.
  const isTestFile = TEST_FILE_RE.test(fileName);
  const isExampleFile = EXAMPLE_FILE_RE.test(fileName) || /example|sample|demo/i.test(matchLineText);
  const isEnvFile = ENV_FILE_RE.test(fileName);
  const isEnvExampleFile = ENV_EXAMPLE_RE.test(fileName);

  // Credential assignment: `password = "..."` / `api_key: "..."`.
  const credMatch = matchLineText.match(CREDENTIAL_VAR_RE);
  const isAssignmentToCredential = !!credMatch;
  const credentialVarName = credMatch?.[1];

  // Authorization header (HTTP): `Authorization: Bearer ...`
  const isAuthorizationHeader = /authorization\s*:\s*bearer\s/i.test(matchLineText) ||
                                /authorization\s*:\s*(?:basic|digest|token)\s/i.test(matchLineText);

  // Value-level placeholder detection: many sample secrets literally contain
  // "EXAMPLE" / "PLACEHOLDER" / "YOUR_" / "XXXX" / "TEST" in the value
  // itself (e.g. AKIAIOSFODNN7EXAMPLE is the AWS-published sample key).
  const isPlaceholderValue = !!rawValue && isPlaceholderSecretValue(rawValue);

  const signals: ContextSignals = {
    inComment,
    inDocString,
    isTestFile,
    isExampleFile,
    isEnvFile,
    isEnvExampleFile,
    isAssignmentToCredential,
    isAuthorizationHeader,
    credentialVarName,
  };

  return scoreContext(signals, evidence, isPlaceholderValue);
}

/** Returns true if the secret value looks like a documented placeholder
 *  rather than a real credential.
 *
 *  EXAMPLE/PLACEHOLDER are matched CASE-SENSITIVELY as substrings — this
 *  catches the AWS-published sample access key (which ends in EXAMPLE)
 *  without matching real values like "postgres://u:p@db.example.com" or
 *  "user@example.com". */
export function isPlaceholderSecretValue(rawValue: string): boolean {
  if (/EXAMPLE|PLACEHOLDER/.test(rawValue)) return true;
  if (/\b(your[_-]?key|your[_-]?secret|replace[_-]?me|replace[_-]?this|xxxx|test[_-]?key|test[_-]?secret|dummy[_-]?key|fake[_-]?key)\b/i.test(rawValue)) return true;
  if (/<[a-z][a-z0-9_\- ]*>/i.test(rawValue)) return true;
  if (rawValue.includes("...")) return true;
  return false;
}

function isInsideBlockComment(lines: string[], matchLine: number): boolean {
  // Walk backwards looking for an unbalanced /* without a following */
  let depth = 0;
  for (let i = matchLine - 1; i >= 0; i--) {
    const line = lines[i] || "";
    // count /* and */ on this line
    const opens = (line.match(/\/\*/g) || []).length;
    const closes = (line.match(/\*\//g) || []).length;
    depth += closes - opens; // closing comments reduce depth
    if (depth > 0) return true; // we are inside a block comment
  }
  return false;
}

function scoreContext(s: ContextSignals, evidence: string, isPlaceholderValue: boolean): ContextResult {
  // ---- False-positive path: explicit examples / placeholders ----
  // .env.example is a documented file of placeholders — never report as a leak.
  if (s.isEnvExampleFile) {
    return {
      summary: "found in a .env.example template file (placeholder, not a real credential)",
      evidence,
      boost: -100,
      isFalsePositive: true,
    };
  }
  // Value itself looks like a placeholder (e.g. AKIAIOSFODNN7EXAMPLE) — suppress.
  if (isPlaceholderValue) {
    return {
      summary: "value contains placeholder marker (EXAMPLE/PLACEHOLDER/YOUR_/XXXX/<…>)",
      evidence,
      boost: -100,
      isFalsePositive: true,
    };
  }
  // Inside a comment + an example-ish word → suppress.
  if (s.inComment && /example|sample|placeholder|your_|replace_|xxxx|<|\.\.\.|todo|fixme/i.test(evidence)) {
    return {
      summary: "inside a comment containing placeholder/example text (false positive)",
      evidence,
      boost: -100,
      isFalsePositive: true,
    };
  }
  // Inside a docstring → suppress.
  if (s.inDocString) {
    return {
      summary: "inside a docstring/triple-quoted block (documentation, not active code)",
      evidence,
      boost: -50,
      isFalsePositive: true,
    };
  }

  // ---- Boost path ----
  const boosts: string[] = [];
  let boost = 0;

  if (s.isAssignmentToCredential) {
    boosts.push(`assigned to credential variable "${s.credentialVarName}"`);
    boost += 12;
  }
  if (s.isEnvFile) {
    boosts.push("in a .env file (intended secret store — but should not be committed)");
    boost += 6;
  }
  if (s.isAuthorizationHeader) {
    boosts.push("in an Authorization: Bearer header");
    boost += 10;
  }

  // ---- Depress path (still report, but lower confidence) ----
  if (s.inComment && boost === 0) {
    boosts.push("inside a comment");
    boost -= 15;
  }
  if (s.isTestFile) {
    boosts.push("in a test file");
    boost -= 10;
  }
  if (s.isExampleFile) {
    boosts.push("in an example/sample file");
    boost -= 25;
  }

  const summary = boosts.length > 0 ? boosts.join("; ") : "no special context";
  return { summary, evidence, boost, isFalsePositive: false };
}

// ---------- Phase 4 §4 — Confidence ----------

function computeConfidence(
  rule: Rule,
  value: string,
  entropy: number,
  encoding: SecretEncoding,
  ctx: ContextResult,
): number {
  let c = rule.baselineConfidence;

  // Entropy adjustment based on encoding-specific threshold.
  const threshold = entropyThreshold(encoding);
  if (entropy < threshold - 1.5) {
    // Well below the encoding's expected randomness → likely placeholder.
    c -= 20;
  } else if (entropy < threshold) {
    c -= 8;
  } else if (entropy > threshold + 0.8) {
    // Above threshold → strong signal of a real secret.
    c += 8;
  }

  // Context adjustment.
  c += ctx.boost;

  // Format-specific floor: known-format rules (AWS, GitHub, Stripe, OpenAI,
  // Slack, Google) keep a minimum confidence even with weak context, because
  // the format itself is a strong signal. Generic / heuristic rules (API-KEY,
  // API-SK, JWT, Azure) drop further to avoid noise.
  const hasFormatFloor =
    rule.id !== "SEC-API-KEY" &&
    rule.id !== "SEC-API-SK" &&
    rule.id !== "SEC-JWT" &&
    rule.id !== "SEC-AZURE";
  const floor = hasFormatFloor ? 55 : 30;

  // Suppress entirely if context flagged it as a false positive (.env.example,
  // docstring, comment-with-placeholder). Still return a low non-zero number
  // so the hit is preserved (callers can filter by confidence < threshold).
  if (ctx.isFalsePositive) return Math.max(0, Math.min(20, c));

  void value; // (kept for future per-value heuristics)
  return Math.max(floor, Math.min(99, Math.round(c)));
}

// ---------- Phase 4 §4 — Fingerprinting ----------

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

// ---------- Phase 4 §4 — Duplicate suppression ----------

/** Collapse duplicate secret hits (same rawHash) into a single finding.
 *  - The canonical hit is the one with the HIGHEST confidence (so a real
 *    occurrence of a secret wins over a false-positive occurrence of the
 *    same value in a comment / .env.example).
 *  - `evidence` is the union of snippets from every file the secret was found in.
 *  - `line` is the line of the canonical occurrence; downstream consumers can
 *    inspect `evidence` for the full list.
 *
 *  This implements the Phase 4 requirement: "same secret in multiple files =
 *  one finding with multiple evidence". */
export function dedupSecrets(hits: SecretHit[]): SecretHit[] {
  const byHash = new Map<string, SecretHit>();
  for (const h of hits) {
    const existing = byHash.get(h.rawHash);
    if (!existing) {
      byHash.set(h.rawHash, { ...h, evidence: h.evidence ? [...h.evidence] : [] });
      continue;
    }
    // Merge: union the evidence; keep the higher-confidence hit as canonical.
    const evidenceSet = new Set<string>(existing.evidence || []);
    if (h.evidence) for (const e of h.evidence) evidenceSet.add(e);
    if (h.snippet) evidenceSet.add(h.snippet);

    const canonical = h.confidence > existing.confidence ? h : existing;
    const other = h.confidence > existing.confidence ? existing : h;
    const merged: SecretHit = {
      ...canonical,
      evidence: [...evidenceSet],
      // Repeated occurrence in a different file → small confidence bump
      // (multiple sightings = more likely real).
      confidence: Math.min(99, canonical.confidence + 2),
      context: `${canonical.context} | also seen at line ${other.line}${other.file ? ` in ${other.file}` : ""}`,
    };
    byHash.set(h.rawHash, merged);
  }
  return [...byHash.values()];
}

/** Scan multiple files at once and return deduplicated hits across all of them.
  * Each entry should be { filePath, code }. */
export function scanFilesForSecrets(files: { filePath: string; code: string }[]): SecretHit[] {
  const all: SecretHit[] = [];
  for (const f of files) {
    all.push(...detectSecretsInFile(f.code, f.filePath));
  }
  return dedupSecrets(all);
}
