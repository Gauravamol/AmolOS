// XSS detection — real rules.
import type { Finding, VulnerabilityCategory } from "@/lib/sentinelos/types";
import { lineOf, snippet, nextFindingId } from "./index";

const cat: VulnerabilityCategory = "xss";

export function detectXss(code: string, ctx: { filePath?: string } = {}): Finding[] {
  const findings: Finding[] = [];

  // Rule 1: innerHTML / outerHTML assignment from a variable
  const innerHtml = /\.innerHTML\s*=\s*([^;]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = innerHtml.exec(code)) !== null) {
    const rhs = m[1];
    // skip pure string literals (safe)
    if (/^\s*(['"`])([^`'"]*)\1\s*$/.test(rhs.trim())) continue;
    const line = lineOf(code, m.index);
    findings.push({
      id: nextFindingId(),
      rule: "XSS-001",
      category: cat,
      severity: "high",
      line,
      message:
        "Assignment to .innerHTML with a non-literal value. If the value includes user input, this is a reflected/stored XSS vector. Use textContent or a sanitization library.",
      snippet: snippet(code, m.index),
      autofix:
        "Use textContent for plain text, or sanitize HTML before assignment:\n  el.textContent = userInput;\n  // or\n  el.innerHTML = DOMPurify.sanitize(userInput);",
      confidence: 84,
    });
  }

  // Rule 2: dangerouslySetInnerHTML (React)
  const dsi = /dangerouslySetInnerHTML\s*=\s*\{\{\s*__html\s*:\s*([^}]+)\}\}/gi;
  while ((m = dsi.exec(code)) !== null) {
    const rhs = m[1];
    if (/^\s*(['"`])([^`'"]*)\1\s*$/.test(rhs.trim())) continue;
    findings.push({
      id: nextFindingId(),
      rule: "XSS-002",
      category: cat,
      severity: "high",
      line: lineOf(code, m.index),
      message:
        "React dangerouslySetInnerHTML set from a non-literal. Bypasses React's XSS protection. Sanitize with DOMPurify first.",
      snippet: snippet(code, m.index),
      autofix:
        "import DOMPurify from 'dompurify';\n<div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(html) }} />",
      confidence: 88,
    });
  }

  // Rule 3: document.write with a variable
  const docWrite = /document\.write\s*\(([^)]+)\)/gi;
  while ((m = docWrite.exec(code)) !== null) {
    const rhs = m[1];
    if (/^\s*(['"`])([^`'"]*)\1\s*$/.test(rhs.trim())) continue;
    findings.push({
      id: nextFindingId(),
      rule: "XSS-003",
      category: cat,
      severity: "high",
      line: lineOf(code, m.index),
      message: "document.write() with a non-literal value. Classic XSS sink. Avoid document.write entirely.",
      snippet: snippet(code, m.index),
      confidence: 80,
    });
  }

  // Rule 4: eval of a variable (also flagged by RCE, but it's an XSS/JS-injection sink)
  const evalCall = /\beval\s*\(\s*([^)]+)\)/gi;
  while ((m = evalCall.exec(code)) !== null) {
    const rhs = m[1];
    if (/^\s*(['"`])([^`'"]*)\1\s*$/.test(rhs.trim())) continue;
    findings.push({
      id: nextFindingId(),
      rule: "XSS-004",
      category: cat,
      severity: "critical",
      line: lineOf(code, m.index),
      message: "eval() called with a non-literal. Arbitrary JavaScript execution sink — XSS and RCE.",
      snippet: snippet(code, m.index),
      confidence: 90,
    });
  }

  // Rule 5: reflected user input into HTML response (Express/Next res.write / Response with template)
  const reflect = /(?:res\.write|res\.send|res\.end|new\s+Response)\s*\([^)]*(?:req\.(?:query|body|params|headers)|request\.(?:query|body|params))/gi;
  while ((m = reflect.exec(code)) !== null) {
    findings.push({
      id: nextFindingId(),
      rule: "XSS-005",
      category: cat,
      severity: "high",
      line: lineOf(code, m.index),
      message: "Request input reflected directly into an HTTP response without escaping. Reflected XSS.",
      snippet: snippet(code, m.index),
      confidence: 75,
    });
  }

  return findings;
}

// Runtime: detect XSS payload in a value.
export function detectXssInValue(value: string): { rule: string; severity: string; payload: string } | null {
  if (/<script\b/i.test(value) && /<\/script>|src=/i.test(value)) return { rule: "XSS-REQ-01", severity: "high", payload: value };
  if (/<[^>]+on\w+\s*=\s*['"]?[^'"]*['"]?/i.test(value)) return { rule: "XSS-REQ-02", severity: "high", payload: value };
  if (/javascript:\s*\S/i.test(value)) return { rule: "XSS-REQ-03", severity: "medium", payload: value };
  if (/<iframe\b|<object\b|<embed\b/i.test(value)) return { rule: "XSS-REQ-04", severity: "medium", payload: value };
  return null;
}
