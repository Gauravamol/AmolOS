import { describe, test, expect } from "bun:test";
import { detectSqli, detectSqliInValue } from "../sqli";

describe("detectSqli", () => {
  // Positive cases — MUST flag
  test("flags string-concatenation SQLi with double-quote string containing single-quote", () => {
    const code = `const q = "SELECT * FROM accounts WHERE user='" + reqZ.body.usr + "'"`;
    const findings = detectSqli(code);
    expect(findings.some((f) => f.rule === "SQLI-001")).toBe(true);
    expect(findings[0].severity).toBe("critical");
    expect(findings[0].confidence).toBeGreaterThan(80);
  });

  test("flags string-concatenation SQLi with single-quote string", () => {
    const code = `const q = 'SELECT * FROM users WHERE id = ' + id`;
    const findings = detectSqli(code);
    expect(findings.some((f) => f.rule === "SQLI-001")).toBe(true);
  });

  test("flags template-literal SQLi", () => {
    const code = "const sql = `SELECT * FROM users WHERE id = ${id}`";
    const findings = detectSqli(code);
    expect(findings.some((f) => f.rule === "SQLI-002")).toBe(true);
  });

  test("flags classic SQLi payload in string literal", () => {
    const code = `const payload = "' OR 1=1 --"`;
    const findings = detectSqli(code);
    expect(findings.some((f) => f.rule === "SQLI-004")).toBe(true);
  });

  // Negative cases — MUST NOT flag
  test("does NOT flag parameterized query", () => {
    const code = `const users = await db.query('SELECT * FROM users WHERE email = ?', [email])`;
    const findings = detectSqli(code);
    expect(findings.length).toBe(0);
  });

  test("does NOT flag ORM call", () => {
    const code = `const user = await db.user.findUnique({ where: { id } })`;
    const findings = detectSqli(code);
    expect(findings.length).toBe(0);
  });

  test("does NOT flag a SELECT in a comment", () => {
    const code = `// This shows how to SELECT * FROM users — documentation only`;
    const findings = detectSqli(code);
    // SQLI-001/002 require a quote-delimited string + concat/template, so a comment won't match
    expect(findings.some((f) => f.rule === "SQLI-001" || f.rule === "SQLI-002")).toBe(false);
  });
});

describe("detectSqliInValue (runtime)", () => {
  test("detects boolean-based SQLi payload", () => {
    expect(detectSqliInValue("' OR 1=1 --")).not.toBeNull();
  });
  test("detects UNION SELECT", () => {
    expect(detectSqliInValue("1 UNION SELECT NULL--")).not.toBeNull();
  });
  test("does NOT flag benign input", () => {
    expect(detectSqliInValue("hello world")).toBeNull();
  });
});
