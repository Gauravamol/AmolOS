// REAL enterprise: organizations CRUD (the tenant boundary).
// C2: POST (create org) is permission-gated (tenant.manage). GET (list) is public read-only.
import { NextResponse } from "next/server";
import { getOrganizations, createOrganization, logAudit } from "@/lib/sentinelos/repo";
import { requirePermission } from "@/lib/sentinelos/identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const orgs = await getOrganizations();
    return NextResponse.json({ organizations: orgs });
  } catch (e) {
    return NextResponse.json({ organizations: [], error: String(e) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    // C2: require tenant.manage permission
    const identity = await requirePermission("tenant.manage");
    const body = await req.json().catch(() => ({}));
    if (!body.name) return NextResponse.json({ error: "name required" }, { status: 400 });
    const org = await createOrganization({ name: body.name, plan: body.plan, region: body.region, seats: body.seats, ownerId: body.ownerId || identity.user.id });
    await logAudit({ actorId: identity.user.id, actorLabel: identity.user.email, actorType: "user", action: "tenant.manage", resource: org.id, result: "success", organizationId: org.id });
    return NextResponse.json({ organization: org });
  } catch (e: any) {
    if (e.status === 401) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (e.status === 403) return NextResponse.json({ error: "Forbidden — requires tenant.manage permission" }, { status: 403 });
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
