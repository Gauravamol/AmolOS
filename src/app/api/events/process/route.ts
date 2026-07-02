// Event processor endpoint — drains the EventQueue (Section 8).
// In production this is a background worker; here it's an endpoint so the UI/cron can trigger it.
import { NextResponse } from "next/server";
import { drainQueue } from "@/lib/sentinelos/events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const processed = await drainQueue(50);
    return NextResponse.json({ ok: true, processed });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
