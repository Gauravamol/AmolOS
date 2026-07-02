// AmolOS Phase 2 seed — Identity, Organization, RBAC foundation.
// Seeds: permission catalog, system roles + grants, a default org, owner user,
// a membership, security rules. NEVER seeds fake findings/threats/metrics.
import { PrismaClient } from "@prisma/client";
import { PERMISSION_CATALOG, SYSTEM_ROLES } from "../src/lib/sentinelos/permissions";

const db = new PrismaClient();

async function main() {
  console.log("🌱 Seeding AmolOS Phase 2 identity & RBAC foundation…");

  // 1. Permission catalog
  console.log("  ↳ Permissions…");
  for (const p of PERMISSION_CATALOG) {
    await db.permission.upsert({
      where: { action: p.action },
      update: { resource: p.resource, description: p.description, category: p.category, isDangerous: p.isDangerous ?? false },
      create: { action: p.action, resource: p.resource, description: p.description, category: p.category, isDangerous: p.isDangerous ?? false },
    });
  }

  // 2. System roles + grants (global roles, organizationId = null)
  console.log("  ↳ System roles…");
  for (const role of SYSTEM_ROLES) {
    // SQLite treats NULL as distinct in unique constraints, so use findFirst for system roles.
    let created = await db.role.findFirst({ where: { slug: role.slug, organizationId: null } });
    if (!created) {
      created = await db.role.create({
        data: { organizationId: null, name: role.name, slug: role.slug, description: role.description, color: role.color, weight: role.weight, isSystem: true, isDefault: role.isDefault ?? false },
      });
    } else {
      created = await db.role.update({
        where: { id: created.id },
        data: { name: role.name, description: role.description, color: role.color, weight: role.weight, isSystem: true, isDefault: role.isDefault ?? false },
      });
    }
    // Grant permissions
    for (const action of role.permissions) {
      const perm = await db.permission.findUnique({ where: { action } });
      if (perm) {
        await db.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: created.id, permissionId: perm.id } },
          update: {},
          create: { roleId: created.id, permissionId: perm.id },
        });
      }
    }
  }

  // 3. Default organization + owner
  console.log("  ↳ Default organization + owner…");
  const owner = await db.user.upsert({
    where: { email: "owner@amolos.dev" },
    update: {},
    create: { email: "owner@amolos.dev", name: "Amol", status: "active", mfa: false },
  });

  const org = await db.organization.upsert({
    where: { slug: "amolos" },
    update: { ownerId: owner.id },
    create: { name: "AmolOS", slug: "amolos", plan: "enterprise", region: "us-east-1", seats: 50, ownerId: owner.id },
  });

  // 4. Owner membership with org-owner role
  const orgOwnerRole = await db.role.findFirst({ where: { slug: "org-owner", organizationId: null } });
  if (orgOwnerRole) {
    await db.membership.upsert({
      where: { userId_organizationId: { userId: owner.id, organizationId: org.id } },
      update: {},
      create: { userId: owner.id, organizationId: org.id, roleId: orgOwnerRole.id, status: "active", joinedAt: new Date() },
    });
  }
  await db.user.update({ where: { id: owner.id }, data: { activeOrgId: org.id } });

  // 5. Internal project = AmolOS protecting itself
  const project = await db.project.upsert({
    where: { organizationId_slug: { organizationId: org.id, slug: "amolos-console" } },
    update: {},
    create: { organizationId: org.id, name: "AmolOS Console", slug: "amolos-console", language: "typescript", repo: "self" },
  });

  // 6. Security rules (platform-level)
  console.log("  ↳ Security rules…");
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
    await db.securityRule.upsert({ where: { name: r.name }, update: {}, create: r });
  }

  console.log(`✓ Seeded ${PERMISSION_CATALOG.length} permissions, ${SYSTEM_ROLES.length} system roles`);
  console.log(`✓ Default org: ${org.name} (${org.slug}), owner: ${owner.email}`);
  console.log(`✓ ${rules.length} security rules, 1 internal project`);
  console.log("✓ Public access continues to work — auth unlocks advanced capabilities.");
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(async () => { await db.$disconnect(); });
