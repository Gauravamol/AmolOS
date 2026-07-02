// Path Traversal detection — real rules.
import type { Finding, VulnerabilityCategory } from "@/lib/sentinelos/types";
import { lineOf, snippet, nextFindingId } from "./index";

const cat: VulnerabilityCategory = "rce"; // path traversal categorized under rce in the existing taxonomy

export function detectPathTraversal(code: string): Finding[] {
  const findings: Finding[] = [];

  // Rule 1: filesystem read with user input and no sanitization
  const fsRead = /(?:fs|promises|fsExtra|fse)\.(?:readFile|readFileSync|createReadStream|read|writeFile|writeFileSync)\s*\(\s*([^,)]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = fsRead.exec(code)) !== null) {
    const arg = m[1];
    if (/req\.|request\.|body\.|params\.|query\.|input\.|\$\{/.test(arg) && !/path\.resolve|path\.join\s*\(\s*['"`]|sanitize|safePath|normalize/.test(arg)) {
      findings.push({
        id: nextFindingId(),
        rule: "PATH-001",
        category: cat,
        severity: "critical",
        line: lineOf(code, m.index),
        message:
          "Filesystem operation with a path derived from request input and no visible sanitization. Path traversal (../../etc/passwd) is possible. Resolve and validate against an allowed root.",
        snippet: snippet(code, m.index),
        autofix:
          "Resolve and confine the path to an allowed directory:\n  const root = path.resolve(ALLOWED_DIR);\n  const target = path.resolve(root, userInput);\n  if (!target.startsWith(root + path.sep)) throw new Error('path traversal blocked');",
        confidence: 86,
      });
    }
  }

  // Rule 2: classic path traversal payload in a string literal.
  // NOTE: must use the `g` flag — without it, exec() returns the same match forever (infinite loop).
  const payload = /(?:\.\.\/){2,}|\.\.\\{2,}|%2e%2e%2f|%2e%2e%5c/gi;
  while ((m = payload.exec(code)) !== null) {
    findings.push({
      id: nextFindingId(),
      rule: "PATH-002",
      category: cat,
      severity: "high",
      line: lineOf(code, m.index),
      message: "Path traversal payload detected in a string literal.",
      snippet: snippet(code, m.index),
      confidence: 80,
    });
  }

  return findings;
}

// Runtime: detect path traversal in a request value.
export function detectPathTraversalInValue(value: string): { rule: string; severity: string; payload: string } | null {
  if (/(?:\.\.\/){2,}/.test(value) || /(?:\.\.\\){2,}/.test(value)) return { rule: "PATH-REQ-01", severity: "critical", payload: value };
  if (/%2e%2e%2f|%2e%2e\\/i.test(value)) return { rule: "PATH-REQ-02", severity: "critical", payload: value };
  if (/\.\.%2f|\.\.%5c/i.test(value)) return { rule: "PATH-REQ-03", severity: "high", payload: value };
  return null;
}
