// REAL enterprise: organizations CRUD (the tenant boundary)
import { NextResponse } from "next/server";
import { getOrganizations, createOrganization, logAudit } from "@/lib/sentinelos/repo";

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
    const body = await req.json().catch(() => ({}));
    if (!body.name) return NextResponse.json({ error: "name required" }, { status: 400 });
    const org = await createOrganization({ name: body.name, plan: body.plan, region: body.region, seats: body.seats, ownerId: body.ownerId });
    await logAudit({ actor: "system", actorType: "system", action: "tenant.manage", resource: org.id, result: "success", organizationId: org.id });
    return NextResponse.json({ organization: org });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
