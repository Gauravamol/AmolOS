// REAL enterprise: team memberships + invite.
// C2: POST (invite) is permission-gated (team.invite). GET (list) is public read-only.
import { NextResponse } from "next/server";
import { getMembers, inviteMember, logAudit } from "@/lib/sentinelos/repo";
import { getIdentity, requirePermission } from "@/lib/sentinelos/identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // Public read-only (members list is visible to authenticated users; public sees org members)
    const identity = await getIdentity();
    const members = await getMembers(identity?.organization?.id ?? null);
    return NextResponse.json({ team: members });
  } catch (e) {
    return NextResponse.json({ team: [], error: String(e) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    // C2: require team.invite permission
    const identity = await requirePermission("team.invite");
    const body = await req.json().catch(() => ({}));
    if (!body.email) return NextResponse.json({ error: "email required" }, { status: 400 });
    // Use the caller's org if not explicitly provided
    const organizationId = body.organizationId || identity.organization?.id;
    if (!organizationId) return NextResponse.json({ error: "organizationId required" }, { status: 400 });
    const membership = await inviteMember({
      email: body.email,
      name: body.name,
      organizationId,
      roleSlug: body.roleSlug || "developer",
      invitedBy: identity.user.email,
    });
    await logAudit({ actorId: identity.user.id, actorLabel: identity.user.email, actorType: "user", action: "team.invite", resource: membership.id, result: "success", organizationId });
    return NextResponse.json({ membership });
  } catch (e: any) {
    if (e.status === 401) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (e.status === 403) return NextResponse.json({ error: "Forbidden — requires team.invite permission" }, { status: 403 });
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
