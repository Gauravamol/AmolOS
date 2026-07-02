import { describe, test, expect } from "bun:test";
import { evaluateHeaders, SENTINELOS_HEADERS } from "../headers";

describe("evaluateHeaders", () => {
  test("flags missing CSP", () => {
    const result = evaluateHeaders({});
    expect(result.missing.some((m) => m.header === "content-security-policy")).toBe(true);
    expect(result.score).toBeLessThan(100);
    expect(result.findings.length).toBeGreaterThan(0);
  });

  test("flags missing HSTS", () => {
    const result = evaluateHeaders({});
    expect(result.missing.some((m) => m.header === "strict-transport-security")).toBe(true);
  });

  test("passes when all required headers are present and valid", () => {
    const result = evaluateHeaders({
      "content-security-policy": "default-src 'self'; object-src 'none'",
      "strict-transport-security": "max-age=63072000; includeSubDomains; preload",
      "x-frame-options": "DENY",
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      "permissions-policy": "camera=()",
    });
    expect(result.missing.length).toBe(0);
    expect(result.score).toBe(100);
    expect(result.findings.length).toBe(0);
  });

  test("SENTINELOS_HEADERS score < 100 because dev CSP includes unsafe-inline/eval (real finding)", () => {
    // AmolOS's own CSP allows 'unsafe-inline' + 'unsafe-eval' for Next.js dev mode.
    // This is a REAL weakness the evaluator correctly flags — not a test bug.
    const result = evaluateHeaders(SENTINELOS_HEADERS);
    expect(result.missing.length).toBe(0); // all headers present
    expect(result.score).toBeLessThan(100); // but CSP is weak
    expect(result.findings.some((f) => f.rule.startsWith("HEADER-WEAK"))).toBe(true);
  });

  test("flags weak CSP (unsafe-inline)", () => {
    const result = evaluateHeaders({
      "content-security-policy": "default-src 'self' 'unsafe-inline'",
      "strict-transport-security": "max-age=63072000",
      "x-frame-options": "DENY",
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      "permissions-policy": "camera=()",
    });
    expect(result.findings.some((f) => f.rule.startsWith("HEADER-WEAK"))).toBe(true);
    expect(result.score).toBeLessThan(100);
  });

  test("SENTINELOS_HEADERS has all required headers", () => {
    expect(SENTINELOS_HEADERS["content-security-policy"]).toBeDefined();
    expect(SENTINELOS_HEADERS["strict-transport-security"]).toBeDefined();
    expect(SENTINELOS_HEADERS["x-frame-options"]).toBeDefined();
    expect(SENTINELOS_HEADERS["x-content-type-options"]).toBe("nosniff");
    expect(SENTINELOS_HEADERS["referrer-policy"]).toBeDefined();
    expect(SENTINELOS_HEADERS["permissions-policy"]).toBeDefined();
  });
});
