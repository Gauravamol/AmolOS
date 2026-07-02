// GET /api/identity/roles — returns all system roles + their permission grants.
// Used by the Organization module to render the role hierarchy + RBAC matrix.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const roles = await db.role.findMany({
      where: { organizationId: null, isSystem: true },
      orderBy: { weight: "desc" },
      include: { permissions: { include: { permission: true } } },
    });
    const out = roles.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      description: r.description,
      color: r.color,
      weight: r.weight,
      isDefault: r.isDefault,
      permissions: r.permissions.map((rp) => ({
        action: rp.permission.action,
        resource: rp.permission.resource,
        category: rp.permission.category,
        isDangerous: rp.permission.isDangerous,
      })),
    }));
    return NextResponse.json({ roles: out });
  } catch (e) {
    return NextResponse.json({ roles: [], error: String(e) }, { status: 500 });
  }
}
