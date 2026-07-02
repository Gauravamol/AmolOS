import { describe, test, expect } from "bun:test";
import { analyzeAst } from "../ast";

describe("analyzeAst — taint-flow analysis", () => {
  test("flags SQLi taint flow: req.query → db.query via template literal", () => {
    const code = `const id = req.query.id;
const sql = \`SELECT * FROM users WHERE id = \${id}\`;
db.query(sql);`;
    const findings = analyzeAst(code, "typescript", "test.ts");
    expect(findings.some((f) => f.rule === "AST-SQLI-001")).toBe(true);
  });

  test("flags XSS taint flow: req.query → innerHTML", () => {
    const code = `const name = req.query.name;
el.innerHTML = name;`;
    const findings = analyzeAst(code, "typescript", "test.ts");
    expect(findings.some((f) => f.rule === "AST-XSS-001")).toBe(true);
  });

  test("flags RCE taint flow: req.query → child_process.exec", () => {
    const code = `const dir = req.query.dir;
child_process.exec('ls ' + dir);`;
    const findings = analyzeAst(code, "typescript", "test.ts");
    expect(findings.some((f) => f.rule === "AST-RCE-001")).toBe(true);
  });

  test("flags SSRF taint flow: req.body → fetch URL", () => {
    const code = `const url = req.body.url;
fetch(url);`;
    const findings = analyzeAst(code, "typescript", "test.ts");
    expect(findings.some((f) => f.rule === "AST-SSRF-001")).toBe(true);
  });

  test("does NOT flag static SQL query (no taint)", () => {
    const code = `const sql = "SELECT * FROM users WHERE id = 1";
db.query(sql);`;
    const findings = analyzeAst(code, "typescript", "test.ts");
    expect(findings.some((f) => f.rule === "AST-SQLI-001")).toBe(false);
  });

  test("does NOT flag textContent assignment (safe sink)", () => {
    const code = `const name = req.query.name;
el.textContent = name;`;
    const findings = analyzeAst(code, "typescript", "test.ts");
    expect(findings.some((f) => f.rule === "AST-XSS-001")).toBe(false);
  });

  test("findings include file, line, rule, and risk explanation", () => {
    const code = `const id = req.query.id;
db.query(\`SELECT * FROM users WHERE id = \${id}\`);`;
    const findings = analyzeAst(code, "typescript", "src/routes/users.ts");
    const f = findings[0];
    expect(f.file).toBe("src/routes/users.ts");
    expect(f.line).toBeGreaterThan(0);
    expect(f.rule).toBeDefined();
    expect(f.message.length).toBeGreaterThan(10);
  });
});
