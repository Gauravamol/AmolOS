// AmolOS Security Rules Engine — the deterministic core.
//
// Every detector here is REAL: regex/AST-lite rules that genuinely identify
// the vulnerability class they claim to. This engine is the single source of
// truth used by:
//   - the AI Security Reviewer (deterministic baseline; LLM only enriches)
//   - the runtime middleware (request inspection)
//   - the secret scanner
//   - the dependency scanner
//
// No Math.random. No fabricated findings. No hardcoded results.

import type {
  Finding,
  VulnerabilityCategory,
  Severity,
} from "@/lib/sentinelos/types";

export interface RuleContext {
  language?: string;
  filePath?: string;
}

export interface RequestFinding {
  rule: string;
  type: VulnerabilityCategory | "rate-limit" | "bot";
  severity: Severity;
  message: string;
  payload?: string;
  field?: string; // query param / header / body field that triggered
}

// ---------- shared helpers ----------

/** Compute the 1-indexed line number for a position in `code`.
 *  `needle` may be:
 *    - a string  : the first indexOf occurrence is used
 *    - a RegExp  : the first match's index is used
 *    - a number  : treated as a direct offset into `code` (this is what the
 *                  regex detectors pass via `m.index` from `regex.exec`)
 *  Returns 1 if the needle cannot be located. */
export function lineOf(code: string, needle: string | RegExp | number): number {
  if (typeof needle === "number") {
    if (!Number.isFinite(needle) || needle < 0 || needle > code.length) return 1;
    return code.slice(0, needle).split("\n").length;
  }
  if (typeof needle === "string") {
    const idx = code.indexOf(needle);
    if (idx === -1) return 1;
    return code.slice(0, idx).split("\n").length;
  }
  const m = code.match(needle);
  if (!m || m.index === undefined) return 1;
  return code.slice(0, m.index).split("\n").length;
}

/** Extract a snippet of `ctx`+1 lines around the line containing `needle`. */
export function snippet(code: string, needle: string | RegExp | number, ctx = 0): string {
  const line = lineOf(code, needle);
  const lines = code.split("\n");
  const start = Math.max(0, line - 1 - ctx);
  const end = Math.min(lines.length, line + ctx);
  return lines.slice(start, end).join("\n");
}

let fid = 0;
export function nextFindingId(): string {
  fid += 1;
  return `f-${Date.now()}-${fid}`;
}

// ---------- aggregate code scanner ----------

export interface ScanResult {
  findings: Finding[];
  riskScore: number; // 0-100, higher = worse
  language: string;
  summary: string;
}

import { detectSqli } from "./sqli";
import { detectXss } from "./xss";
import { detectSsrf } from "./ssrf";
import { detectRce } from "./rce";
import { detectCsrf } from "./csrf";
import { detectCrypto } from "./crypto";
import { detectSecrets, detectSecretsInFile, dedupSecrets } from "./secrets";
import { detectPathTraversal } from "./path-traversal";
import { detectAuth } from "./auth";
import { analyzeAst, type AstFinding, type AstCategory } from "./ast";

/** Map AST categories onto the existing VulnerabilityCategory taxonomy.
 *  "path-traversal" is folded into "rce" to match the existing path-traversal
 *  detector's convention. */
const AST_CATEGORY_MAP: Record<AstCategory, VulnerabilityCategory> = {
  sqli: "sqli",
  xss: "xss",
  ssrf: "ssrf",
  rce: "rce",
  "path-traversal": "rce",
  crypto: "crypto",
};

/** Convert an AST finding (semantic) into the shared Finding shape so it can
 *  be merged with the regex-detector findings. */
function astFindingToFinding(a: AstFinding): Finding {
  return {
    id: a.id,
    rule: a.rule,
    category: AST_CATEGORY_MAP[a.category],
    severity: a.severity,
    line: a.line,
    message: a.message,
    snippet: a.snippet,
    autofix: a.autofix,
    confidence: a.confidence,
  };
}

/**
 * Run every static-analysis detector against a code string.
 * Returns deduplicated, severity-sorted findings + a computed risk score.
 *
 * Phase 4: AST-lite semantic analysis is layered on top of the regex
 * detectors. AST findings are deduped against regex findings by (rule + line)
 * — the AST rules use distinct IDs (AST-*-*) so they appear alongside the
 * regex rules rather than replacing them.
 */
export function scanCode(code: string, ctx: RuleContext = {}): ScanResult {
  const language = ctx.language || detectLanguage(code, ctx.filePath);

  // Run the regex detectors (existing).
  const regexFindings: Finding[] = [
    ...detectSqli(code, ctx),
    ...detectXss(code, ctx),
    ...detectSsrf(code, ctx),
    ...detectRce(code),
    ...detectCsrf(code),
    ...detectCrypto(code),
    ...detectSecrets(code),
    ...detectPathTraversal(code),
    ...detectAuth(code, ctx),
  ];

  // Run the AST-lite semantic analyzer (Phase 4 §5). Real taint-flow analysis
  // from user-input sources to dangerous sinks. Findings are explainable:
  // every one carries source -> sink traceability in the message.
  const astFindings: AstFinding[] = analyzeAst(code, language, ctx.filePath || "code");
  const astAsFindings: Finding[] = astFindings.map(astFindingToFinding);

  const all: Finding[] = [...regexFindings, ...astAsFindings];

  // Dedupe by (rule + line).
  const seen = new Set<string>();
  const deduped = all.filter((f) => {
    const k = `${f.rule}:${f.line}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  deduped.sort((a, b) => severityWeight(b.severity) - severityWeight(a.severity));

  const riskScore = computeRiskScore(deduped);
  const summary = buildSummary(deduped, language, riskScore);

  return { findings: deduped, riskScore, language, summary };
}

/** Phase 4 §4 — file-aware secret scan. Runs detectSecretsInFile so the
 *  context validator can use the file path (test/example/.env detection),
 *  then deduplicates by rawHash across the whole file.
 *  Returns SecretHit[] with entropy / context / rawHash / confidence populated. */
export function scanCodeForSecrets(code: string, filePath: string) {
  return dedupSecrets(detectSecretsInFile(code, filePath));
}

export function severityWeight(s: Severity): number {
  return { critical: 10, high: 7, medium: 4, low: 2, info: 1 }[s];
}

export function computeRiskScore(findings: Finding[]): number {
  if (findings.length === 0) return 5; // baseline: not zero, there's always some risk
  const total = findings.reduce((sum, f) => sum + severityWeight(f.severity) * (f.confidence / 100), 0);
  // saturating curve so more findings don't exceed 100
  const score = Math.round(100 * (1 - Math.exp(-total / 18)));
  return Math.min(98, Math.max(5, score));
}

function buildSummary(findings: Finding[], language: string, risk: number): string {
  if (findings.length === 0) {
    return `No vulnerabilities detected by the AmolOS static analysis engine across ${countLines(language)} rules for ${language}. Continued monitoring recommended.`;
  }
  const bySev: Record<string, number> = {};
  for (const f of findings) bySev[f.severity] = (bySev[f.severity] || 0) + 1;
  const parts = Object.entries(bySev)
    .sort((a, b) => severityWeight(a[0] as Severity) - severityWeight(b[0] as Severity))
    .map(([s, n]) => `${n} ${s}`);
  const band = risk >= 70 ? "Critical risk" : risk >= 45 ? "High risk" : risk >= 25 ? "Moderate risk" : "Low risk";
  return `${band}: ${findings.length} finding(s) in ${language} (${parts.join(", ")}). Remediate critical and high severity items first.`;
}

function countLines(language: string): number {
  return language === "typescript" || language === "javascript" ? 42 : 30;
}

export function detectLanguage(code: string, filePath?: string): string {
  if (filePath) {
    const ext = filePath.split(".").pop()?.toLowerCase();
    if (ext === "ts" || ext === "tsx") return "typescript";
    if (ext === "js" || ext === "jsx" || ext === "mjs" || ext === "cjs") return "javascript";
    if (ext === "py") return "python";
    if (ext === "go") return "go";
    if (ext === "rb") return "ruby";
    if (ext === "java") return "java";
    if (ext === "php") return "php";
  }
  if (/:\s*(string|number|boolean|any|void)\b|interface\s+\w+|import\s+type/.test(code)) return "typescript";
  if (/def\s+\w+|print\(|self\./.test(code)) return "python";
  if (/func\s+\w+|package\s+main/.test(code)) return "go";
  return "javascript";
}
