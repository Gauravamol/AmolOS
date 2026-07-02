import { describe, test, expect, mock, beforeEach, afterEach } from "bun:test";

// TASK 5: dev-login must be HARD-disabled in production.
// We test the route handler directly by stubbing process.env.NODE_ENV.

describe("dev-login production guard", () => {
  const originalEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
  });

  test("returns 403 when NODE_ENV=production", async () => {
    process.env.NODE_ENV = "production";
    // Dynamically import so the env var is read at call time (not module-load time).
    const { POST } = await import("../../app/api/auth/dev-login/route");
    const req = new Request("http://localhost/api/auth/dev-login", { method: "POST" });
    const res = await POST(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBeDefined();
  });

  test("does NOT create a session in production", async () => {
    process.env.NODE_ENV = "production";
    const { POST } = await import("../../app/api/auth/dev-login/route");
    const req = new Request("http://localhost/api/auth/dev-login", { method: "POST" });
    const res = await POST(req);
    // The response must NOT set a session cookie
    const setCookie = res.headers.get("set-cookie");
    expect(setCookie).toBeNull();
  });
});
