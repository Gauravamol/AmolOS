// Session management — list + revoke active sessions.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getIdentity, requireAuth } from "@/lib/sentinelos/identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// List sessions for the current user
export async function GET() {
  try {
    const identity = await requireAuth();
    const sessions = await db.session.findMany({
      where: { userId: identity.user.id, expiresAt: { gt: new Date() } },
      orderBy: { lastUsedAt: "desc" },
      select: { id: true, deviceLabel: true, platform: true, browser: true, ipAddress: true, location: true, trusted: true, createdAt: true, lastUsedAt: true, expiresAt: true },
    });
    return NextResponse.json({ sessions });
  } catch (e: any) {
    if (e.status === 401) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

// Revoke a session by id
export async function DELETE(req: Request) {
  try {
    const identity = await requireAuth();
    const { id } = await req.json().catch(() => ({}));
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
    // Users can only revoke their own sessions
    const session = await db.session.findUnique({ where: { id } });
    if (!session || session.userId !== identity.user.id) {
      return NextResponse.json({ error: "session not found" }, { status: 404 });
    }
    await db.session.delete({ where: { id } });
    await db.auditLog.create({
      data: {
        actorId: identity.user.id,
        actorLabel: identity.user.email,
        actorType: "user",
        action: "auth.logout",
        resource: `session:${id}`,
        result: "success",
      },
    });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    if (e.status === 401) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
