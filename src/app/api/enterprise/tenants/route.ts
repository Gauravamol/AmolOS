// REAL enterprise: tenants CRUD
import { NextResponse } from "next/server";
import { getTenants, createTenant, logAudit } from "@/lib/sentinelos/repo";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const tenants = await getTenants();
    // enrich with real seat/score/project counts
    const out = await Promise.all(
      tenants.map(async (t) => {
        const [usedSeats, projects] = await Promise.all([
          db.user.count({ where: { tenantId: t.id } }),
          db.project.count({ where: { tenantId: t.id } }),
        ]);
        return { ...t, usedSeats, projects, score: 0 }; // score computed per-tenant elsewhere; 0 = not yet scored
      })
    );
    return NextResponse.json({ tenants: out });
  } catch (e) {
    return NextResponse.json({ tenants: [], error: String(e) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!body.name) return NextResponse.json({ error: "name required" }, { status: 400 });
    const tenant = await createTenant({ name: body.name, plan: body.plan, region: body.region, seats: body.seats });
    await logAudit({ actor: "system", actorType: "system", action: "tenant:create", resource: tenant.id, result: "success" });
    return NextResponse.json({ tenant });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
