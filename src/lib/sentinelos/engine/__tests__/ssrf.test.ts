import { describe, test, expect } from "bun:test";
import { detectSsrf } from "../ssrf";

describe("detectSsrf", () => {
  test("flags fetch with template-literal URL from request input", () => {
    const code = "const r = await fetch(`https://api.example.com/${req.query.path}`)";
    const findings = detectSsrf(code);
    expect(findings.some((f) => f.rule === "SSRF-001")).toBe(true);
  });

  test("flags axios.get with URL string containing req input", () => {
    const code = "axios.get(`https://api.example.com/${req.body.path}`)";
    const findings = detectSsrf(code);
    expect(findings.length).toBeGreaterThan(0);
  });

  test("does NOT flag fetch with static URL", () => {
    const code = `const r = await fetch('https://api.example.com/users')`;
    const findings = detectSsrf(code);
    expect(findings.length).toBe(0);
  });

  test("does NOT flag fetch with a safe variable (no req.)", () => {
    const code = `const url = buildUrl(); fetch(url)`;
    const findings = detectSsrf(code);
    // buildUrl() doesn't match the req. pattern — no finding
    expect(findings.some((f) => f.rule === "SSRF-001")).toBe(false);
  });
});
