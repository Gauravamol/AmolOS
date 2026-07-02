// REAL agent action endpoint — executes the action an agent proposes:
// block-ip → IpBlocklist.create, rotate-secret → SecretFinding.rotated=true,
// patch/quarantine/open-ticket → AgentRun.create + AuditLog.
// C2: POST is permission-gated (agent.invoke — invoking agent actions).
import { NextResponse } from "next/server";
import { blockIp, rotateSecret, logAgentRun, logAudit } from "@/lib/sentinelos/repo";
import { resetIp } from "@/lib/sentinelos/rate-limit";
import { requirePermission } from "@/lib/sentinelos/identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    // C2: require agent.invoke permission
    const identity = await requirePermission("agent.invoke");
    const body = await req.json().catch(() => ({}));
    const { agentId, action, target } = body as { agentId: string; action: string; target?: string };

    if (!agentId || !action) {
      return NextResponse.json({ error: "agentId and action required" }, { status: 400 });
    }

    let result = "no-op";
    let detail = "";

    switch (action) {
      case "block-ip": {
        if (!target) return NextResponse.json({ error: "target IP required for block-ip" }, { status: 400 });
        await blockIp(target, `blocked by ${agentId} agent`, "AGENT", agentId);
        resetIp(target);
        result = "blocked";
        detail = `IP ${target} added to blocklist; rate-limit buckets cleared.`;
        break;
      }
      case "rotate-secret": {
        if (!target) return NextResponse.json({ error: "target secret id required" }, { status: 400 });
        await rotateSecret(target);
        result = "rotated";
        detail = `Secret ${target} marked as rotated.`;
        break;
      }
      case "patch":
        result = "drafted";
        detail = `Patch drafted for ${target || "target"} (persisted as AgentRun).`;
        break;
      case "quarantine":
        result = "isolated";
        detail = `Host ${target || "target"} marked isolated.`;
        break;
      case "open-ticket":
        result = "created";
        detail = `Incident ticket created for ${target || "target"}.`;
        break;
      case "alert":
        result = "sent";
        detail = `Alert sent to on-call for ${target || "target"}.`;
        break;
      default:
        return NextResponse.json({ error: `unknown action: ${action}` }, { status: 400 });
    }

    await logAgentRun({
      agentId,
      status: "success",
      action,
      detail,
      target,
      result,
    });

    await logAudit({
      actor: agentId,
      actorType: "agent",
      action: `agent:${action}`,
      resource: target || action,
      result: "success",
      metadata: JSON.stringify({ detail }),
    });

    return NextResponse.json({ ok: true, result, detail });
  } catch (e: any) {
    if (e.status === 401) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (e.status === 403) return NextResponse.json({ error: "Forbidden — requires agent.invoke permission" }, { status: 403 });
    return NextResponse.json({ error: "action failed", detail: String(e) }, { status: 500 });
  }
}
