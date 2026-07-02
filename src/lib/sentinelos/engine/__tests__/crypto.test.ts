import { describe, test, expect } from "bun:test";
import { detectCrypto } from "../crypto";

describe("detectCrypto", () => {
  test("flags MD5 for hashing", () => {
    const code = `const hash = crypto.createHash('md5').update(data).digest('hex')`;
    const findings = detectCrypto(code);
    expect(findings.some((f) => f.rule === "CRYPTO-001")).toBe(true);
  });

  test("flags SHA1 for hashing", () => {
    const code = `const hash = crypto.createHash('sha1').update(data).digest('hex')`;
    const findings = detectCrypto(code);
    expect(findings.some((f) => f.rule === "CRYPTO-001")).toBe(true);
  });

  test("flags Math.random for token generation", () => {
    const code = `const token = Math.random().toString(36)`;
    const findings = detectCrypto(code);
    expect(findings.some((f) => f.rule === "CRYPTO-004")).toBe(true);
  });

  test("flags TLS rejectUnauthorized false", () => {
    const code = `https.get(url, { rejectUnauthorized: false })`;
    const findings = detectCrypto(code);
    expect(findings.some((f) => f.rule === "CRYPTO-005")).toBe(true);
  });

  test("does NOT flag SHA-256", () => {
    const code = `const hash = crypto.createHash('sha256').update(data).digest('hex')`;
    const findings = detectCrypto(code);
    expect(findings.length).toBe(0);
  });

  test("does NOT flag crypto.randomBytes", () => {
    const code = `const token = crypto.randomBytes(32).toString('hex')`;
    const findings = detectCrypto(code);
    expect(findings.length).toBe(0);
  });
});
