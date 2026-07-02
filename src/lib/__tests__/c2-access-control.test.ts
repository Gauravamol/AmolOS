import { describe, test, expect, mock, beforeEach } from "bun:test";

// C2 — Broken Access Control regression tests.
// Every mutating endpoint must return 401 (unauthenticated) or 403 (forbidden)
// when called without the required permission.
//
// We mock the identity module so requirePermission() throws a 401-shaped error
// (as it does for real unauthenticated requests), then verify each route returns 401/403.

// Mock the identity module BEFORE importing the routes.
mock.module("@/lib/sentinelos/identity", () => ({
  getIdentity: async () => null,
  requireAuth: async () => { const e: any = new Error("UNAUTHORIZED"); e.status = 401; throw e; },
  requirePermission: async (_action: string) => { const e: any = new Error("UNAUTHORIZED"); e.status = 401; throw e; },
  hasPermission: async () => false,
  getOrgContext: async () => null,
  createSession: async () => ({ token: "x", expiresAt: new Date() }),
  destroySession: async () => {},
  parseUserAgent: () => ({ deviceLabel: "test", platform: "test", browser: "test" }),
  SESSION_COOKIE_NAME: "amolos_session",
}));

describe("C2 — mutating endpoints are permission-gated", () => {
  const mutatingRoutes = [
    { path: "/api/enterprise/team", body: { email: "x@y.z", organizationId: "fake" }, permission: "team.invite" },
    { path: "/api/enterprise/tenants", body: { name: "Rogue Org" }, permission: "tenant.manage" },
    { path: "/api/secrets/revoke", body: { id: "fake" }, permission: "secret.rotate" },
    { path: "/api/events/process", body: {}, permission: "tenant.manage" },
    { path: "/api/agents/action", body: { agentId: "threat-hunter", action: "block-ip", target: "1.2.3.4" }, permission: "agent.invoke" },
  ];

  for (const route of mutatingRoutes) {
    test(`POST ${route.path} returns 401/403 without auth (needs ${route.permission})`, async () => {
      const modulePath = `../../app${route.path}/route`;
      const mod = await import(modulePath);
      const req = new Request(`http://localhost${route.path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(route.body),
      });
      const res = await mod.POST(req);
      expect([401, 403]).toContain(res.status);
    });
  }
});
