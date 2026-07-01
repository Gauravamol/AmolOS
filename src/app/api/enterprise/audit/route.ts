// REAL enterprise: audit logs (searchable) + CSV export
import { NextResponse } from "next/server";
import { getAuditLogs } from "@/lib/sentinelos/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const search = url.searchParams.get("q") || undefined;
    const format = url.searchParams.get("format");
    const logs = await getAuditLogs(200, search);

    if (format === "csv") {
      const header = "id,timestamp,actor,actorType,action,resource,ip,result\n";
      const rows = logs.map((l) =>
        [l.id, new Date(l.timestamp).toISOString(), esc(l.actor), l.actorType, esc(l.action), esc(l.resource), l.ip || "", l.result]
          .join(",")
      ).join("\n");
      return new Response(header + rows, {
        headers: {
          "content-type": "text/csv",
          "content-disposition": 'attachment; filename="sentinelos-audit.csv"',
        },
      });
    }

    return NextResponse.json({ logs });
  } catch (e) {
    return NextResponse.json({ logs: [], error: String(e) }, { status: 500 });
  }
}

function esc(s: string): string {
  return `"${(s || "").replace(/"/g, '""')}"`;
}
