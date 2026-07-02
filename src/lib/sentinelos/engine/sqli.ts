// SQL Injection detection — real rules.
// Detects string-concatenated queries, raw query builders with user input,
// and dangerous SQL metacharacters in executable contexts.
import type { Finding, VulnerabilityCategory } from "@/lib/sentinelos/types";
import { lineOf, snippet, nextFindingId } from "./index";

const cat: VulnerabilityCategory = "sqli";

export function detectSqli(code: string, ctx: { filePath?: string } = {}): Finding[] {
  const findings: Finding[] = [];
  const file = ctx.filePath || "code";

  // Rule 1: string concatenation into a SQL query with a variable.
  // e.g.  "SELECT ... WHERE id = '" + id + "'"
  //       'SELECT * FROM accounts WHERE user=\'' + reqZ.body.usr + "'"
  // The string literal may contain the OTHER quote char (e.g. ' inside a "..." string),
  // so we match the SQL keyword, then any chars that are NOT the SAME quote that opened
  // the string, then the closing matching quote, then `+ variable`.
  // We try each quote char separately so the negated class is correct per-delimiter.
  const sqliConcatDouble = /(")(?:SELECT|INSERT|UPDATE|DELETE|UNION|DROP|FROM|WHERE)\b[^"]*"\s*\+\s*\w/mgi;
  const sqliConcatSingle = /(')(?:SELECT|INSERT|UPDATE|DELETE|UNION|DROP|FROM|WHERE)\b[^']*'\s*\+\s*\w/mgi;
  const sqliConcatBacktick = /(`)(?:SELECT|INSERT|UPDATE|DELETE|UNION|DROP|FROM|WHERE)\b[^`]*`\s*\+\s*\w/mgi;
  let m: RegExpExecArray | null;
  for (const re of [sqliConcatDouble, sqliConcatSingle, sqliConcatBacktick]) {
    re.lastIndex = 0;
    while ((m = re.exec(code)) !== null) {
      const line = lineOf(code, m.index);
      findings.push({
        id: nextFindingId(),
        rule: "SQLI-001",
        category: cat,
        severity: "critical",
        line,
        message:
          "SQL query built via string concatenation. User input is interpolated directly into the query, enabling SQL injection. Use parameterized queries / prepared statements.",
        snippet: snippet(code, m.index),
        autofix:
          "Replace string concatenation with a parameterized query:\n  db.query('SELECT * FROM users WHERE email = ?', [email])\n  // or with an ORM:\n  await db.user.findMany({ where: { email } })",
        confidence: 92,
      });
    }
  }

  // Rule 2: template literals in SQL strings
  // e.g.  `SELECT * FROM users WHERE id = ${id}`
  const sqliTemplate = /(["'`])(?:SELECT|INSERT|UPDATE|DELETE|UNION|DROP)\b[\s\S]*?\$\{[^}]+\}[\s\S]*?\1/gi;
  while ((m = sqliTemplate.exec(code)) !== null) {
    const line = lineOf(code, m.index);
    findings.push({
      id: nextFindingId(),
      rule: "SQLI-002",
      category: cat,
      severity: "critical",
      line,
      message:
        "SQL query uses a template literal with interpolated values (${...}). This is SQL injection. Use parameter binding.",
      snippet: snippet(code, m.index),
      autofix:
        "Use parameterized query instead of template interpolation:\n  db.query('SELECT * FROM users WHERE id = $1', [id])",
      confidence: 90,
    });
  }

  // Rule 3: raw query with user-controlled variable
  // e.g.  db.query(`...${req.body.x}`)  /  connection.query(req.query.q)
  const rawQuery = /\.(?:query|execute|raw|exec)\s*\(\s*(?:[`'"])[^`'"]*\$\{|\.query\s*\(\s*(?:req|request|body|params|query|input)\b/gi;
  while ((m = rawQuery.exec(code)) !== null) {
    const line = lineOf(code, m.index);
    findings.push({
      id: nextFindingId(),
      rule: "SQLI-003",
      category: cat,
      severity: "high",
      line,
      message:
        "Raw database query invoked with a value derived from request input. Verify the input is parameterized, not interpolated.",
      snippet: snippet(code, m.index),
      confidence: 78,
    });
  }

  // Rule 4: classic SQLi payload in string literals (for scanned input / test code)
  const sqliPayload = /(['"])(?:\s*(?:'|%27)\s*(?:OR|AND)\s+['"]?\d+['"]?\s*=\s*['"]?\d+|UNION\s+SELECT|;\s*(?:DROP|DELETE|UPDATE)\s+|OR\s+1\s*=\s*1|--\s)/gi;
  while ((m = sqliPayload.exec(code)) !== null) {
    const line = lineOf(code, m.index);
    findings.push({
      id: nextFindingId(),
      rule: "SQLI-004",
      category: cat,
      severity: "critical",
      line,
      message: "Literal SQL injection payload detected in source. This string matches a classic SQLi signature.",
      snippet: snippet(code, m.index),
      confidence: 85,
    });
  }

  return findings;
}

// Runtime request inspection: detect SQLi in a single string value.
export function detectSqliInValue(value: string): { rule: string; severity: string; payload: string } | null {
  const v = value.toLowerCase();
  // boolean-based / union / stacked / comment
  if (/(?:'|%27)\s*(?:or|and)\b\s+['"]?\d+['"]?\s*=\s*['"]?\d+/.test(v)) return { rule: "SQLI-REQ-01", severity: "critical", payload: value };
  if (/\bunion\s+(?:all\s+)?select\b/.test(v)) return { rule: "SQLI-REQ-02", severity: "critical", payload: value };
  if (/;\s*(?:drop|delete|update|insert|alter)\s+/i.test(v)) return { rule: "SQLI-REQ-03", severity: "critical", payload: value };
  if (/--\s|\/\*|\*\//.test(v) && /\bselect\b|\bfrom\b|\bwhere\b/.test(v)) return { rule: "SQLI-REQ-04", severity: "high", payload: value };
  if (/\bor\s+1\s*=\s*1\b/.test(v)) return { rule: "SQLI-REQ-05", severity: "critical", payload: value };
  return null;
}
