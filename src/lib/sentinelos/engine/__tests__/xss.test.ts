import { describe, test, expect } from "bun:test";
import { detectXss, detectXssInValue } from "../xss";

describe("detectXss", () => {
  test("flags innerHTML assignment from variable", () => {
    const code = `el.innerHTML = userInput`;
    const findings = detectXss(code);
    expect(findings.some((f) => f.rule === "XSS-001")).toBe(true);
  });

  test("flags dangerouslySetInnerHTML with variable", () => {
    const code = `<div dangerouslySetInnerHTML={{ __html: userHtml }} />`;
    const findings = detectXss(code);
    expect(findings.some((f) => f.rule === "XSS-002")).toBe(true);
  });

  test("flags document.write with variable", () => {
    const code = `document.write(userInput)`;
    const findings = detectXss(code);
    expect(findings.some((f) => f.rule === "XSS-003")).toBe(true);
  });

  test("flags eval with variable", () => {
    const code = `eval(userInput)`;
    const findings = detectXss(code);
    expect(findings.some((f) => f.rule === "XSS-004")).toBe(true);
  });

  test("does NOT flag innerHTML with static string", () => {
    const code = `el.innerHTML = '<p>safe</p>'`;
    const findings = detectXss(code);
    expect(findings.length).toBe(0);
  });

  test("does NOT flag textContent", () => {
    const code = `el.textContent = userInput`;
    const findings = detectXss(code);
    expect(findings.length).toBe(0);
  });
});

describe("detectXssInValue (runtime)", () => {
  test("detects script tag", () => {
    expect(detectXssInValue("<script>alert(1)</script>")).not.toBeNull();
  });
  test("detects onerror handler", () => {
    expect(detectXssInValue("<img src=x onerror=alert(1)>")).not.toBeNull();
  });
  test("does NOT flag benign text", () => {
    expect(detectXssInValue("hello world")).toBeNull();
  });
});
