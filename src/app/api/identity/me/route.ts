// GET /api/identity/me — resolves the current identity (or null for public access).
// This is the core of the "public access continues, auth unlocks" model.
import { NextResponse } from "next/server";
import { getIdentity } from "@/lib/sentinelos/identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const identity = await getIdentity();
    if (!identity) {
      // Public access — not an error, just anonymous.
      return NextResponse.json({
        authenticated: false,
        user: null,
        organization: null,
        membership: null,
        permissions: [],
        isPlatformAdmin: false,
        note: "Public access. Sign in to unlock team management, multi-org, and advanced capabilities.",
      });
    }
    return NextResponse.json({
      authenticated: true,
      user: identity.user,
      organization: identity.organization,
      membership: identity.membership,
      permissions: Array.from(identity.permissions),
      isPlatformAdmin: identity.isPlatformAdmin,
    });
  } catch (e) {
    return NextResponse.json({ authenticated: false, error: String(e) }, { status: 500 });
  }
}
