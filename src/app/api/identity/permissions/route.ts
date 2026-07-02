// GET /api/identity/permissions — the canonical action-based permission catalog.
import { NextResponse } from "next/server";
import { PERMISSION_CATALOG } from "@/lib/sentinelos/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    permissions: PERMISSION_CATALOG,
    count: PERMISSION_CATALOG.length,
  });
}
