// REAL enterprise: team memberships + invite
import { NextResponse } from "next/server";
import { getMembers, inviteMember, logAudit } from "@/lib/sentinelos/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const members = await getMembers();
    return NextResponse.json({ team: members });
  } catch (e) {
    return NextResponse.json({ team: [], error: String(e) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!body.email) return NextResponse.json({ error: "email required" }, { status: 400 });
    if (!body.organizationId) return NextResponse.json({ error: "organizationId required" }, { status: 400 });
    const membership = await inviteMember({
      email: body.email,
      name: body.name,
      organizationId: body.organizationId,
      roleSlug: body.roleSlug || "developer",
      invitedBy: body.invitedBy,
    });
    await logAudit({ actor: "system", actorType: "system", action: "team.invite", resource: membership.id, result: "success", organizationId: body.organizationId });
    return NextResponse.json({ membership });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
