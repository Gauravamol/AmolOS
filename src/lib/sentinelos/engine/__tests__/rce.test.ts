import { describe, test, expect } from "bun:test";
import { detectRce } from "../rce";

describe("detectRce", () => {
  test("flags child_process.exec with req input", () => {
    const code = `import { exec } from 'child_process'; child_process.exec('ls ' + req.query.dir)`;
    const findings = detectRce(code);
    expect(findings.some((f) => f.rule === "RCE-001")).toBe(true);
  });

  test("flags shell template with req input", () => {
    const code = "execSync(`git log ${req.body.ref}`)";
    const findings = detectRce(code);
    expect(findings.length).toBeGreaterThan(0);
  });

  test("flags new Function with variable", () => {
    const code = `const f = new Function(userInput)`;
    const findings = detectRce(code);
    expect(findings.some((f) => f.rule === "RCE-002")).toBe(true);
  });

  test("does NOT flag execFile with static args", () => {
    const code = `execFile('git', ['log', '--oneline'], cb)`;
    const findings = detectRce(code);
    expect(findings.length).toBe(0);
  });

  test("does NOT flag new Function with static string", () => {
    const code = `const f = new Function('return 1')`;
    const findings = detectRce(code);
    expect(findings.length).toBe(0);
  });
});
