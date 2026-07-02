import { describe, test, expect } from "bun:test";
import { detectPathTraversal, detectPathTraversalInValue } from "../path-traversal";

describe("detectPathTraversal", () => {
  test("flags fs.readFile with req input", () => {
    const code = `fs.readFile(req.query.file, (err, data) => {})`;
    const findings = detectPathTraversal(code);
    expect(findings.some((f) => f.rule === "PATH-001")).toBe(true);
  });

  test("flags fs.readFile with template literal", () => {
    const code = "fs.readFile(`/uploads/${req.body.name}`)";
    const findings = detectPathTraversal(code);
    expect(findings.length).toBeGreaterThan(0);
  });

  test("flags literal path traversal payload", () => {
    const code = `const path = "../../etc/passwd"`;
    const findings = detectPathTraversal(code);
    expect(findings.some((f) => f.rule === "PATH-002")).toBe(true);
  });

  test("does NOT flag fs.readFile with path.resolve", () => {
    const code = `const safe = path.resolve(ROOT, req.query.f); fs.readFile(safe)`;
    const findings = detectPathTraversal(code);
    // The path.resolve call means the input is sanitized — no PATH-001
    expect(findings.some((f) => f.rule === "PATH-001")).toBe(false);
  });

  test("does NOT flag static fs.readFile", () => {
    const code = `fs.readFile('/etc/hosts', (err, data) => {})`;
    const findings = detectPathTraversal(code);
    expect(findings.length).toBe(0);
  });
});

describe("detectPathTraversalInValue (runtime)", () => {
  test("detects ../etc/passwd", () => {
    expect(detectPathTraversalInValue("../../../etc/passwd")).not.toBeNull();
  });
  test("detects encoded traversal", () => {
    expect(detectPathTraversalInValue("%2e%2e%2f%2e%2e%2fetc")).not.toBeNull();
  });
  test("does NOT flag benign path", () => {
    expect(detectPathTraversalInValue("/api/users")).toBeNull();
  });
});
