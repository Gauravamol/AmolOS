import { describe, test, expect } from "bun:test";
import { detectCsrf } from "../csrf";

describe("detectCsrf", () => {
  test("flags POST handler without CSRF check", () => {
    const code = `export async function POST(req) { return Response.json({ ok: true }) }`;
    const findings = detectCsrf(code);
    expect(findings.some((f) => f.rule === "CSRF-001")).toBe(true);
  });

  test("flags app.post without CSRF check", () => {
    const code = `app.post('/api/data', (req, res) => res.send('ok'))`;
    const findings = detectCsrf(code);
    expect(findings.some((f) => f.rule === "CSRF-001")).toBe(true);
  });

  test("does NOT flag POST handler WITH csrf check", () => {
    const code = `export async function POST(req) {
      const token = req.headers.get('x-csrf-token');
      if (!verifyCsrf(token)) return new Response('forbidden', { status: 403 });
      return Response.json({ ok: true });
    }`;
    const findings = detectCsrf(code);
    expect(findings.length).toBe(0);
  });

  test("does NOT flag GET handler", () => {
    const code = `export async function GET(req) { return Response.json({ ok: true }) }`;
    const findings = detectCsrf(code);
    expect(findings.length).toBe(0);
  });

  test("does NOT flag SameSite cookie usage", () => {
    const code = `app.post('/api/data', (req, res) => {
      res.cookie('session', token, { sameSite: 'strict' });
      res.send('ok');
    })`;
    const findings = detectCsrf(code);
    expect(findings.length).toBe(0);
  });
});
