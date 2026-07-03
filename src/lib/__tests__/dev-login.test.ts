import { describe, test, expect, afterEach } from "bun:test";

describe("C1 — dev-login production guard", () => {
  const originalEnv = process.env.NODE_ENV;
  const originalAllow = process.env.ALLOW_DEV_LOGIN;
  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
    process.env.ALLOW_DEV_LOGIN = originalAllow;
  });

  test("route returns 403 when NODE_ENV=production and ALLOW_DEV_LOGIN is unset", async () => {
    process.env.NODE_ENV = "production";
    process.env.ALLOW_DEV_LOGIN = ""; // explicitly empty = not "true"
    const mod = await import("../../app/api/auth/dev-login/route");
    const req = new Request("http://localhost/api/auth/dev-login", { method: "POST" });
    const res = await mod.POST(req);
    expect(res.status).toBe(403);
  });

  test("route does NOT set a session cookie in production without ALLOW_DEV_LOGIN", async () => {
    process.env.NODE_ENV = "production";
    process.env.ALLOW_DEV_LOGIN = "";
    const mod = await import("../../app/api/auth/dev-login/route");
    const req = new Request("http://localhost/api/auth/dev-login", { method: "POST" });
    const res = await mod.POST(req);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  test("devLogin() throws in production without ALLOW_DEV_LOGIN", async () => {
    process.env.NODE_ENV = "production";
    process.env.ALLOW_DEV_LOGIN = "";
    const { devLogin } = await import("../../lib/auth");
    expect(devLogin()).rejects.toThrow("disabled in production");
  });

  test("route returns 403 when ALLOW_DEV_LOGIN is not 'true' (e.g. 'false')", async () => {
    process.env.NODE_ENV = "production";
    process.env.ALLOW_DEV_LOGIN = "false";
    const mod = await import("../../app/api/auth/dev-login/route");
    const req = new Request("http://localhost/api/auth/dev-login", { method: "POST" });
    const res = await mod.POST(req);
    expect(res.status).toBe(403);
  });

  test("route is NOT blocked when ALLOW_DEV_LOGIN=true in production", async () => {
    process.env.NODE_ENV = "production";
    process.env.ALLOW_DEV_LOGIN = "true";
    const mod = await import("../../app/api/auth/dev-login/route");
    const req = new Request("http://localhost/api/auth/dev-login", { method: "POST" });
    const res = await mod.POST(req);
    // Should NOT be 403 — it should proceed (may be 200 or 500 depending on DB, but not 403)
    expect(res.status).not.toBe(403);
  });
});
