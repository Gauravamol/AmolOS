import { describe, test, expect, mock, beforeAll, afterAll } from "bun:test";
import { db } from "../../lib/db";

// H1 route-level isolation test: calls the ACTUAL secrets/scan GET handler
// with org A's identity mocked, and asserts org B's secrets are NOT in the response.
// This catches leaks that a repo-function-only test would miss.

describe("H1 — route-level tenant isolation (secrets/scan GET)", () => {
  let orgA: { id: string };
  let orgB: { id: string };
  let secretA_id: string;
  let secretB_id: string;

  beforeAll(async () => {
    orgA = await db.organization.create({ data: { name: "Route Iso A", slug: "route-iso-a-" + Date.now(), plan: "team" } });
    orgB = await db.organization.create({ data: { name: "Route Iso B", slug: "route-iso-b-" + Date.now(), plan: "team" } });

    const sA = await db.secretFinding.create({
      data: { organizationId: orgA.id, type: "aws", provider: "AWS", value: "AKIA****AAAA", file: "a.ts", line: 1, severity: "critical", rule: "TEST-A" },
    });
    const sB = await db.secretFinding.create({
      data: { organizationId: orgB.id, type: "github", provider: "GitHub", value: "ghp_****BBBB", file: "b.ts", line: 2, severity: "critical", rule: "TEST-B" },
    });
    secretA_id = sA.id;
    secretB_id = sB.id;
  });

  afterAll(async () => {
    await db.secretFinding.deleteMany({ where: { id: { in: [secretA_id, secretB_id] } } }).catch(() => {});
    await db.organization.deleteMany({ where: { id: { in: [orgA.id, orgB.id] } } }).catch(() => {});
  });

  test("org A's GET /api/secrets/scan does NOT return org B's secrets", async () => {
    // Mock the identity module so getIdentity() returns org A's identity
    mock.module("@/lib/sentinelos/identity", () => ({
      getIdentity: async () => ({
        authenticated: true,
        user: { id: "user-a", email: "a@test.io", name: "User A" },
        organization: { id: orgA.id, name: "Route Iso A", slug: "route-iso-a", plan: "team" },
        membership: { roleId: "r", roleSlug: "developer", roleWeight: 30 },
        permissions: new Set(),
        isPlatformAdmin: false,
      }),
      requireAuth: async () => ({ user: { id: "user-a", email: "a@test.io", name: "User A" }, organization: { id: orgA.id }, membership: null, permissions: new Set(), isPlatformAdmin: false }),
      requirePermission: async () => ({ user: { id: "user-a", email: "a@test.io", name: "User A" }, organization: { id: orgA.id }, membership: null, permissions: new Set(), isPlatformAdmin: false }),
      hasPermission: async () => true,
      getOrgContext: async () => orgA.id,
      createSession: async () => ({ token: "x", expiresAt: new Date() }),
      destroySession: async () => {},
      parseUserAgent: () => ({ deviceLabel: "test", platform: "test", browser: "test" }),
      SESSION_COOKIE_NAME: "amolos_session",
    }));

    // Import the route handler AFTER mocking
    const mod = await import("../../app/api/secrets/scan/route");
    const req = new Request("http://localhost/api/secrets/scan", { method: "GET" });
    const res = await mod.GET(req);
    const body = await res.json();

    // Org A should see its own secret but NOT org B's
    const ids = (body.findings || []).map((f: any) => f.id);
    expect(ids).toContain(secretA_id);
    expect(ids).not.toContain(secretB_id);
  });

  test("unauthenticated GET returns no secrets (no org context)", async () => {
    mock.module("@/lib/sentinelos/identity", () => ({
      getIdentity: async () => null,
      requireAuth: async () => { const e: any = new Error("UNAUTHORIZED"); e.status = 401; throw e; },
      requirePermission: async () => { const e: any = new Error("UNAUTHORIZED"); e.status = 401; throw e; },
      hasPermission: async () => false,
      getOrgContext: async () => null,
      createSession: async () => ({ token: "x", expiresAt: new Date() }),
      destroySession: async () => {},
      parseUserAgent: () => ({ deviceLabel: "test", platform: "test", browser: "test" }),
      SESSION_COOKIE_NAME: "amolos_session",
    }));

    const mod = await import("../../app/api/secrets/scan/route");
    const req = new Request("http://localhost/api/secrets/scan", { method: "GET" });
    const res = await mod.GET(req);
    const body = await res.json();
    // No org → no secrets returned at all
    expect(body.findings).toEqual([]);
  });
});
