// Finding lifecycle — transition the status of a vulnerability or secret.
// Enforces a real state machine; records every transition immutably.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/sentinelos/identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Valid state machine transitions (per the PRD finding lifecycle).
const VULN_TRANSITIONS: Record<string, string[]> = {
  open: ["triaging", "false_positive"],
  triaging: ["patching", "accepted", "false_positive", "open"],
  patching: ["resolved", "open"],
  resolved: ["open"], // reopen
  accepted: ["open", "patching"], // un-accept
  false_positive: ["open"],
};

const SECRET_TRANSITIONS: Record<string, string[]> = {
  open: ["rotated", "false_positive"],
  rotated: ["open"],
  false_positive: ["open"],
};

export async function POST(req: Request) {
  try {
    const identity = await requirePermission("vulnerability.update");
    const body = await req.json().catch(() => ({}));
    const { findingType, findingId, toStatus, reason } = body as {
      findingType: "vulnerability" | "secret"; findingId: string; toStatus: string; reason?: string;
    };

    if (!findingType || !findingId || !toStatus) {
      return NextResponse.json({ error: "findingType, findingId, toStatus required" }, { status: 400 });
    }

    // Fetch the finding + current status
    let currentStatus: string;
    if (findingType === "vulnerability") {
      const f = await db.vulnerability.findUnique({ where: { id: findingId } });
      if (!f) return NextResponse.json({ error: "finding not found" }, { status: 404 });
      currentStatus = f.status;
    } else {
      const f = await db.secretFinding.findUnique({ where: { id: findingId } });
      if (!f) return NextResponse.json({ error: "finding not found" }, { status: 404 });
      currentStatus = f.rotated ? "rotated" : "open";
    }

    // Validate the transition
    const transitions = findingType === "vulnerability" ? VULN_TRANSITIONS : SECRET_TRANSITIONS;
    const allowed = transitions[currentStatus] || [];
    if (!allowed.includes(toStatus)) {
      return NextResponse.json({ error: `invalid transition: ${currentStatus} → ${toStatus}`, allowed }, { status: 400 });
    }

    // Apply the transition
    if (findingType === "vulnerability") {
      await db.vulnerability.update({ where: { id: findingId }, data: { status: toStatus } });
    } else {
      await db.secretFinding.update({ where: { id: findingId }, data: { rotated: toStatus === "rotated", rotatedBy: identity.user.email, rotatedAt: new Date() } });
    }

    // Record the immutable transition history
    await db.findingTransition.create({
      data: {
        findingType,
        findingId,
        fromStatus: currentStatus,
        toStatus,
        reason: reason || null,
        actorId: identity.user.id,
        actorLabel: identity.user.email,
      },
    });

    // Audit log
    await db.auditLog.create({
      data: {
        actorId: identity.user.id,
        actorLabel: identity.user.email,
        actorType: "user",
        action: "vulnerability.update",
        resource: `${findingType}:${findingId}`,
        result: "success",
        metadata: JSON.stringify({ from: currentStatus, to: toStatus, reason }),
      },
    });

    return NextResponse.json({ ok: true, from: currentStatus, to: toStatus });
  } catch (e: any) {
    if (e.status === 401) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (e.status === 403) return NextResponse.json({ error: "Forbidden — requires vulnerability.update" }, { status: 403 });
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
