// REAL secret revoke — marks a secret as rotated in the DB + audit log.
// C2: POST is permission-gated (secret.rotate).
import { NextResponse } from "next/server";
import { rotateSecret, logAudit } from "@/lib/sentinelos/repo";
import { requirePermission } from "@/lib/sentinelos/identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    // C2: require secret.rotate permission
    const identity = await requirePermission("secret.rotate");
    const body = await req.json().catch(() => ({}));
    const id: string | undefined = body.id;
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
    await rotateSecret(id);
    await logAudit({ actorId: identity.user.id, actorLabel: identity.user.email, actorType: "user", action: "secret.rotate", resource: id, result: "success" });
    return NextResponse.json({ ok: true, id, rotated: true });
  } catch (e: any) {
    if (e.status === 401) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (e.status === 403) return NextResponse.json({ error: "Forbidden — requires secret.rotate permission" }, { status: 403 });
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
