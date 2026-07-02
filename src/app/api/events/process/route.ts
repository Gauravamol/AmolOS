// Event processor endpoint — drains the EventQueue (Section 8).
// C2: POST is permission-gated (platform.admin or tenant.manage) — a publicly-triggerable
// processor is a DoS vector. In production this runs as a background worker with its own auth.
import { NextResponse } from "next/server";
import { drainQueue } from "@/lib/sentinelos/events";
import { requirePermission } from "@/lib/sentinelos/identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    // C2: require tenant.manage (org admins can trigger event processing for their org)
    await requirePermission("tenant.manage");
    const processed = await drainQueue(50);
    return NextResponse.json({ ok: true, processed });
  } catch (e: any) {
    if (e.status === 401) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (e.status === 403) return NextResponse.json({ error: "Forbidden — requires tenant.manage permission" }, { status: 403 });
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
