// GET /api/identity/organizations — returns organizations (public: the default org; authed: user's orgs).
import { NextResponse } from "next/server";
import { getIdentity } from "@/lib/sentinelos/identity";
import { getOrganizations } from "@/lib/sentinelos/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const identity = await getIdentity();
    const orgs = await getOrganizations();
    // For public users, return the orgs (read-only view of the platform org).
    // For authed users, flag which orgs they're a member of.
    const out = orgs.map((o) => ({
      id: o.id,
      name: o.name,
      slug: o.slug,
      plan: o.plan,
      region: o.region,
      seats: o.seats,
      members: o._count?.memberships ?? 0,
      projects: o._count?.projects ?? 0,
      isMember: identity ? !!identity.organization && identity.organization.id === o.id : false,
    }));
    return NextResponse.json({ organizations: out, authenticated: !!identity });
  } catch (e) {
    return NextResponse.json({ organizations: [], error: String(e) }, { status: 500 });
  }
}
