// REAL secret revoke — marks a secret as rotated in the DB + audit log.
import { NextResponse } from "next/server";
import { rotateSecret, logAudit } from "@/lib/sentinelos/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const id: string | undefined = body.id;
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
    await rotateSecret(id);
    await logAudit({ actor: "system", actorType: "system", action: "secret:rotate", resource: id, result: "success" });
    return NextResponse.json({ ok: true, id, rotated: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
