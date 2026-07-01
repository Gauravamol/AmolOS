// REAL agent status — tasksToday + threatsMitigated from the AgentRun table.
import { NextResponse } from "next/server";
import { AGENTS } from "@/lib/sentinelos/data";
import { getAgentStats } from "@/lib/sentinelos/repo";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const out = await Promise.all(
      AGENTS.map(async (a) => {
        const stats = await getAgentStats(a.id);
        // status is derived from recent activity: if a run in the last 5 min → active, else idle
        const recent = await db.agentRun.findFirst({
          where: { agentId: a.id, createdAt: { gte: new Date(Date.now() - 5 * 60_000) } },
        });
        const status: SecurityAgentStatus = recent ? (a.id === "incident-response" ? "investigating" : "active") : "idle";
        return { ...a, tasksToday: stats.tasksToday, threatsMitigated: stats.threatsMitigated, status };
      })
    );
    return NextResponse.json({ agents: out });
  } catch (e) {
    return NextResponse.json({ agents: AGENTS, error: String(e) }, { status: 500 });
  }
}

type SecurityAgentStatus = "active" | "idle" | "investigating" | "blocked";
