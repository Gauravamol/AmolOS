import { describe, test, expect } from "bun:test";
import { scanCode } from "../index";

// Regression tests for the auditor's TASK 1 gaps + the unified-merge guarantee.
describe("scanCode — unified merge (TASK 1 regression)", () => {
  test("flags BOTH string-concat SQLi AND AWS key in the auditor's sample", () => {
    const code = `const q = "SELECT * FROM accounts WHERE user='" + reqZ.body.usr + "'";
const AWS_KEY = "AKIAIOSFODNN7EXAMPLE";`;
    const result = scanCode(code, { language: "typescript" });
    const rules = result.findings.map((f) => f.rule);
    expect(rules).toContain("SQLI-001"); // string-concat SQLi
    expect(rules).toContain("SEC-AWS-KEY"); // secret merged into scanCode
    expect(result.findings.length).toBeGreaterThanOrEqual(2);
  });

  test("returns 0 findings for clean code (no false positives)", () => {
    const clean = `import { db } from '@/lib/db';
import { randomBytes } from 'crypto';
export async function getUser(id: string) {
  return db.user.findUnique({ where: { id } });
}
export function renderName(name: string) {
  el.textContent = name;
}
export function makeToken() {
  return randomBytes(32).toString('hex');
}`;
    const result = scanCode(clean, { language: "typescript" });
    expect(result.findings.length).toBe(0);
  });

  test("dedupes findings by rule+line", () => {
    // The same vuln shouldn't produce duplicate findings from regex + AST.
    const code = `const id = req.query.id;
const sql = \`SELECT * FROM users WHERE id = \${id}\`;
db.query(sql);`;
    const result = scanCode(code, { language: "typescript" });
    const keys = new Set(result.findings.map((f) => `${f.rule}:${f.line}`));
    expect(result.findings.length).toBe(keys.size);
  });
});
