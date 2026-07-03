// Dev-login — sandbox fallback when OAuth credentials are absent.
// Creates a REAL session for the seeded owner and sets the httpOnly cookie.
import { NextResponse } from "next/server";
import { devLogin, hasOAuthConfigured, SESSION_COOKIE_NAME } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    // Production guard: block by default, but allow explicit opt-in via ALLOW_DEV_LOGIN=true
    // (for sandbox/preview environments that run with NODE_ENV=production).
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEV_LOGIN !== "true") {
      return NextResponse.json({ error: "Not available" }, { status: 403 });
    }
    // If real OAuth is configured, refuse dev-login (force the real flow).
    if (hasOAuthConfigured()) {
      return NextResponse.json({ error: "OAuth is configured — use /api/auth/signin." }, { status: 400 });
    }

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "0.0.0.0";
    const ua = req.headers.get("user-agent") || undefined;

    const { token, expiresAt, user } = await devLogin(ip, ua);

    // Log the auth event
    await db.auditLog.create({
      data: {
        actorId: user.id,
        actorLabel: user.email,
        actorType: "user",
        action: "auth.login",
        resource: "session",
        ip,
        result: "success",
        metadata: JSON.stringify({ method: "dev-login" }),
      },
    });

    const res = NextResponse.json({ ok: true, user });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: expiresAt,
    });
    return res;
  } catch (e) {
    return NextResponse.json({ error: "dev-login failed", detail: String(e) }, { status: 500 });
  }
}
