import { describe, test, expect, afterEach } from "bun:test";

describe("C1 — dev-login production guard", () => {
  const originalEnv = process.env.NODE_ENV;
  afterEach(() => { process.env.NODE_ENV = originalEnv; });

  test("route returns 403 when NODE_ENV=production", async () => {
    process.env.NODE_ENV = "production";
    // Re-import so the module picks up env (route reads env at call time)
    const mod = await import("../../app/api/auth/dev-login/route");
    const req = new Request("http://localhost/api/auth/dev-login", { method: "POST" });
    const res = await mod.POST(req);
    expect(res.status).toBe(403);
  });

  test("route does NOT set a session cookie in production", async () => {
    process.env.NODE_ENV = "production";
    const mod = await import("../../app/api/auth/dev-login/route");
    const req = new Request("http://localhost/api/auth/dev-login", { method: "POST" });
    const res = await mod.POST(req);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  test("devLogin() throws in production", async () => {
    process.env.NODE_ENV = "production";
    const { devLogin } = await import("../../lib/auth");
    expect(devLogin()).rejects.toThrow("disabled in production");
  });
});
