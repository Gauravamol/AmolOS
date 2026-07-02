// Sign-out — destroys the session + clears the cookie.
import { NextResponse } from "next/server";
import { destroyDevSession, SESSION_COOKIE_NAME, hasOAuthConfigured } from "@/lib/auth";
import { cookies } from "next/headers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
    if (token) {
      await destroyDevSession(token);
    }
    const res = NextResponse.json({ ok: true });
    res.cookies.delete(SESSION_COOKIE_NAME);
    return res;
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
