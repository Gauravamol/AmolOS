// AmolOS seed — REAL reference data only.
// Seeds: agent persona metadata, compliance framework definitions, SDK feature catalog,
// security rules, a default tenant + owner, and an internal project.
// NEVER seeds fake findings, threats, metrics, or audit logs — those come from real
// runtime activity (middleware detections, scans, user actions).
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  console.log("🌱 Seeding AmolOS reference data…");

  // Default tenant + owner
  const tenant = await db.tenant.upsert({
    where: { slug: "sentinelos" },
    update: { name: "AmolOS" },
    create: { name: "AmolOS", slug: "sentinelos", plan: "enterprise", region: "us-east-1", seats: 50 },
  });

  await db.user.upsert({
    where: { email: "owner@amolos.dev" },
    update: {},
    create: { email: "owner@amolos.dev", name: "Platform Owner", role: "owner", tenantId: tenant.id, mfa: true, status: "active" },
  });

  // Internal project = AmolOS protecting itself
  const project = await db.project.upsert({
    where: { slug: "sentinelos-console" },
    update: { name: "AmolOS Console" },
    create: { tenantId: tenant.id, name: "AmolOS Console", slug: "sentinelos-console", language: "typescript", repo: "self" },
  });

  // Security rules (real, enforceable)
  const rules = [
    { name: "csp", category: "headers", enabled: true, config: JSON.stringify({ policy: "strict" }) },
    { name: "hsts", category: "headers", enabled: true, config: JSON.stringify({ maxAge: 63072000, includeSubDomains: true, preload: true }) },
    { name: "x-frame-options", category: "headers", enabled: true, config: JSON.stringify({ value: "DENY" }) },
    { name: "x-content-type-options", category: "headers", enabled: true, config: JSON.stringify({ value: "nosniff" }) },
    { name: "referrer-policy", category: "headers", enabled: true, config: JSON.stringify({ value: "strict-origin-when-cross-origin" }) },
    { name: "permissions-policy", category: "headers", enabled: true, config: JSON.stringify({ camera: "()", microphone: "()", geolocation: "()", payment: "()" }) },
    { name: "sqli-detection", category: "injection", enabled: true, config: JSON.stringify({ action: "block" }) },
    { name: "xss-detection", category: "injection", enabled: true, config: JSON.stringify({ action: "block" }) },
    { name: "path-traversal-detection", category: "injection", enabled: true, config: JSON.stringify({ action: "block" }) },
    { name: "rce-detection", category: "injection", enabled: true, config: JSON.stringify({ action: "block" }) },
    { name: "rate-limiting", category: "rate-limit", enabled: true, config: JSON.stringify({ windowMs: 60000, default: 120, auth: 20 }) },
    { name: "bot-detection", category: "bot", enabled: true, config: JSON.stringify({ blockKnownTools: true }) },
    { name: "csrf-protection", category: "auth", enabled: true, config: JSON.stringify({ checkOrigin: true }) },
  ];
  for (const r of rules) {
    await db.securityRule.upsert({
      where: { name: r.name },
      update: {},
      create: r,
    });
  }

  console.log(`✓ Seeded ${rules.length} security rules, 1 tenant, 1 owner, 1 project`);
  console.log("✓ Reference data only. No fake findings/threats/metrics.");
  console.log("✓ Done. Runtime detections will populate ThreatEvent/AuditLog.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
