import { NextResponse } from "next/server";

import { AGENTS } from "@/lib/sentinelos/data";
import type { SecurityAgent } from "@/lib/sentinelos/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/agents/status
 * Returns the AGENTS fleet with lightly randomized tasksToday / threatsMitigated
 * so the dashboard feels live between polls. Source data stays the canonical
 * AGENTS export from data.ts.
 */
export async function GET() {
  try {
    const now = Date.now();
    const live: SecurityAgent[] = AGENTS.map((a) => {
      // Jitter between -2..+3 tasks, -1..+2 threats.
      const taskJitter = Math.floor(Math.random() * 6) - 2;
      const threatJitter = Math.floor(Math.random() * 4) - 1;
      const tasksToday = Math.max(0, a.tasksToday + taskJitter);
      const threatsMitigated = Math.max(0, a.threatsMitigated + threatJitter);

      return {
        ...a,
        tasksToday,
        threatsMitigated,
      };
    });

    return NextResponse.json({
      ok: true,
      ts: now,
      agents: live,
    });
  } catch (err) {
    console.error("[agents/status] failure:", err);
    return NextResponse.json(
      { ok: false, error: "agent status unavailable", agents: AGENTS },
      { status: 200 } // 200 + fallback payload so the UI never breaks
    );
  }
}
