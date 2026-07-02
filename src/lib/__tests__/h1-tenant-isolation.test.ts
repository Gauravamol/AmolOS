import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { db } from "../../lib/db";
import { getVulns, getScans, getSecrets, createOrganization, createScan } from "../../lib/sentinelos/repo";

// H1 — Tenant isolation: two orgs cannot see each other's vulns/scans/secrets.
describe("H1 — tenant isolation", () => {
  let orgA: { id: string };
  let orgB: { id: string };
  let projectA: { id: string };
  let projectB: { id: string };
  let vulnA: string;
  let secretB: string;

  beforeAll(async () => {
    // Create two orgs
    orgA = await createOrganization({ name: "Isolation Test A", plan: "team" });
    orgB = await createOrganization({ name: "Isolation Test B", plan: "team" });

    // Create a project in each org
    projectA = await db.project.create({ data: { organizationId: orgA.id, name: "Proj A", slug: "iso-test-a-" + Date.now() } });
    projectB = await db.project.create({ data: { organizationId: orgB.id, name: "Proj B", slug: "iso-test-b-" + Date.now() } });

    // Create a vuln in org A's project
    const v = await db.vulnerability.create({ data: { projectId: projectA.id, title: "Org A vuln", category: "sqli", severity: "critical", cvss: 9.5, status: "open", rule: "TEST-A" } });
    vulnA = v.id;

    // Create a secret in org B
    const s = await db.secretFinding.create({ data: { organizationId: orgB.id, type: "aws", provider: "AWS", value: "AKIA****TEST", file: "test.ts", line: 1, severity: "critical", rule: "TEST-B" } });
    secretB = s.id;

    // Create a scan in org A's project
    await createScan({ projectId: projectA.id, type: "review", status: "complete", score: 50, findings: 1 });
  });

  afterAll(async () => {
    // Clean up
    await db.vulnerability.deleteMany({ where: { id: vulnA } }).catch(() => {});
    await db.secretFinding.deleteMany({ where: { id: secretB } }).catch(() => {});
    await db.scan.deleteMany({ where: { project: { organizationId: { in: [orgA.id, orgB.id] } } } }).catch(() => {});
    await db.project.deleteMany({ where: { organizationId: { in: [orgA.id, orgB.id] } } }).catch(() => {});
    await db.organization.deleteMany({ where: { id: { in: [orgA.id, orgB.id] } } }).catch(() => {});
  });

  test("org A cannot see org B's secrets", async () => {
    const secrets = await getSecrets(orgA.id, 50);
    expect(secrets.find((s) => s.id === secretB)).toBeUndefined();
  });

  test("org B cannot see org A's vulns", async () => {
    const vulns = await getVulns(orgB.id, 50);
    expect(vulns.find((v) => v.id === vulnA)).toBeUndefined();
  });

  test("org A sees its own vulns", async () => {
    const vulns = await getVulns(orgA.id, 50);
    expect(vulns.find((v) => v.id === vulnA)).toBeDefined();
  });

  test("org B sees its own secrets", async () => {
    const secrets = await getSecrets(orgB.id, 50);
    expect(secrets.find((s) => s.id === secretB)).toBeDefined();
  });

  test("org A cannot see org B's scans", async () => {
    const scansA = await getScans(orgA.id, 50);
    const scansB = await getScans(orgB.id, 50);
    // Org A's scans should all belong to org A projects
    for (const s of scansA) {
      expect(s.project.organizationId).toBe(orgA.id);
    }
    // Org B's scans (if any) should all belong to org B projects
    for (const s of scansB) {
      expect(s.project.organizationId).toBe(orgB.id);
    }
  });
});
