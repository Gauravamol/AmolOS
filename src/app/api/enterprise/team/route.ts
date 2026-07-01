// REAL enterprise: team + invite
import { NextResponse } from "next/server";
import { getTeam, inviteUser, logAudit } from "@/lib/sentinelos/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const team = await getTeam();
    return NextResponse.json({ team });
  } catch (e) {
    return NextResponse.json({ team: [], error: String(e) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!body.email) return NextResponse.json({ error: "email required" }, { status: 400 });
    const user = await inviteUser({ email: body.email, name: body.name, role: body.role || "developer", tenantId: body.tenantId });
    await logAudit({ actor: "system", actorType: "system", action: "user:invite", resource: user.id, result: "success" });
    return NextResponse.json({ user });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
