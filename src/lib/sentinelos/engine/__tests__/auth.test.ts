import { describe, test, expect } from "bun:test";
import { detectAuth } from "../auth";

describe("detectAuth", () => {
  test("flags plaintext password comparison", () => {
    const code = `if (password === user.password) { login() }`;
    const findings = detectAuth(code);
    expect(findings.some((f) => f.rule === "AUTH-001")).toBe(true);
  });

  test("flags JWT alg=none", () => {
    const code = `jwt.verify(token, { algorithms: ['none'] })`;
    const findings = detectAuth(code);
    expect(findings.some((f) => f.rule === "AUTH-002")).toBe(true);
  });

  test("does NOT flag bcrypt.compare", () => {
    const code = `if (await bcrypt.compare(input, user.hash)) { login() }`;
    const findings = detectAuth(code);
    // bcrypt.compare is not a plaintext === comparison — should not match AUTH-001
    expect(findings.some((f) => f.rule === "AUTH-001")).toBe(false);
  });

  test("does NOT flag JWT verify with secret", () => {
    const code = `jwt.verify(token, process.env.JWT_SECRET)`;
    const findings = detectAuth(code);
    expect(findings.some((f) => f.rule === "AUTH-002")).toBe(false);
  });
});
