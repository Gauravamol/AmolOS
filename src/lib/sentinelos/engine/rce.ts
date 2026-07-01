// RCE / Code Injection detection — real rules.
import type { Finding, VulnerabilityCategory } from "@/lib/sentinelos/types";
import { lineOf, snippet, nextFindingId } from "./index";

const cat: VulnerabilityCategory = "rce";

export function detectRce(code: string): Finding[] {
  const findings: Finding[] = [];

  // Rule 1: child_process.exec/spawn with user input
  const child = /child_process\.(?:exec|execSync|spawn|spawnSync|fork|execFile)\s*\(\s*([^,)]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = child.exec(code)) !== null) {
    const arg = m[1];
    if (/req\.|request\.|body\.|params\.|query\.|input\.|\$\{/.test(arg)) {
      findings.push({
        id: nextFindingId(),
        rule: "RCE-001",
        category: cat,
        severity: "critical",
        line: lineOf(code, m.index),
        message: "child_process command built from request input. Direct remote code execution. Never pass user input to a shell — use execFile with arg arrays.",
        snippet: snippet(code, m.index),
        autofix:
          "Use execFile with an argument array (no shell) and validate input:\n  import { execFile } from 'child_process';\n  execFile('git', ['log', '--oneline', validatedHash], cb);",
        confidence: 93,
      });
    }
  }

  // Rule 2: Function constructor / new Function with dynamic code
  const funcCtor = /new\s+Function\s*\(([^)]+)\)/gi;
  while ((m = funcCtor.exec(code)) !== null) {
    if (!/^\s*(['"`])([^`'"]*)\1\s*$/.test(m[1].trim())) {
      findings.push({
        id: nextFindingId(),
        rule: "RCE-002",
        category: cat,
        severity: "critical",
        line: lineOf(code, m.index),
        message: "new Function() with a non-literal body. Arbitrary code execution.",
        snippet: snippet(code, m.index),
        confidence: 88,
      });
    }
  }

  // Rule 3: vm.runIn* with dynamic code
  const vmRun = /vm\.(?:runInNewContext|runInThisContext|runInContext|Script)\s*\(/gi;
  while ((m = vmRun.exec(code)) !== null) {
    findings.push({
      id: nextFindingId(),
      rule: "RCE-003",
      category: cat,
      severity: "high",
      line: lineOf(code, m.index),
      message: "Node vm module used to execute code. vm is NOT a security sandbox. Use isolated-vm or a real sandbox.",
      snippet: snippet(code, m.index),
      confidence: 80,
    });
  }

  // Rule 4: shell option / backtick command with interpolation
  const shellTpl = /(?:execSync|`|spawnSync)\s*[^;]*\$\{(?:req|request|body|params|query|input)\./gi;
  while ((m = shellTpl.exec(code)) !== null) {
    findings.push({
      id: nextFindingId(),
      rule: "RCE-004",
      category: cat,
      severity: "critical",
      line: lineOf(code, m.index),
      message: "Shell command template with interpolated request input. Command injection / RCE.",
      snippet: snippet(code, m.index),
      confidence: 86,
    });
  }

  return findings;
}
