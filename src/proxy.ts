// AmolOS runtime protection — REAL middleware.
// This is the Security SDK enforced on AmolOS itself. Every incoming request is:
//   1. Checked against the IP blocklist
//   2. Rate-limited (token bucket per IP + route class)
//   3. Inspected for attack signatures (SQLi/XSS/path-traversal/RCE/scanning/bot/CSRF)
//   4. Given real security headers
// Every detection writes a REAL ThreatEvent row to the DB via the repo layer.
// This makes the threat feed, map, dashboard counters, and audit log REAL by construction.

import { NextRequest, NextResponse } from "next/server";
import { inspectRequest } from "@/lib/sentinelos/engine/request-rules";
import { SENTINELOS_HEADERS } from "@/lib/sentinelos/engine/headers";
import { rateLimit } from "@/lib/sentinelos/rate-limit";
import { logThreat, isIpBlocked } from "@/lib/sentinelos/repo";

export const config = {
  // Run on everything except Next internals + static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo.svg).*)"],
};

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const method = req.method;
  const ip = getClientIp(req);
  const userAgent = req.headers.get("user-agent") || "";
  const headers: Record<string, string> = {};
  req.headers.forEach((v, k) => { headers[k] = v; });

  // 1. IP blocklist (real DB check)
  try {
    if (await isIpBlocked(ip)) {
      await logThreat({
        type: "scanning", sourceIp: ip, target: pathname, severity: "high",
        blocked: true, payload: "blocked IP attempted access", rule: "BLOCKLIST",
        userAgent,
      });
      return block(req, "blocked by AmolOS IP blocklist");
    }
  } catch {
    // DB unavailable — fail open for availability, but still inspect below
  }

  // 2. Rate limiting
  const routeClass = pathname.startsWith("/api/auth") || pathname.includes("/login")
    ? "auth"
    : pathname.startsWith("/api/") ? "api" : "default";
  const rl = rateLimit(ip, routeClass);
  if (!rl.allowed) {
    await logThreat({
      type: "rate-limit", sourceIp: ip, target: pathname, severity: "medium",
      blocked: true, payload: `exceeded ${rl.limit} req/min`, rule: "RATE-LIMIT", userAgent,
    });
    const res = NextResponse.json({ error: "Too many requests", retryAfter: Math.ceil((rl.resetAt - Date.now()) / 1000) }, { status: 429 });
    addHeaders(res);
    res.headers.set("retry-after", String(Math.ceil((rl.resetAt - Date.now()) / 1000)));
    res.headers.set("x-ratelimit-limit", String(rl.limit));
    res.headers.set("x-ratelimit-remaining", "0");
    return res;
  }

  // 3. Request inspection (the real rules engine)
  // NOTE: Some API routes legitimately receive code/attack payloads for scanning.
  // These routes are exempt from BODY inspection (they still get headers + rate limit + IP blocklist).
  // The route handlers themselves are responsible for sanitizing their inputs.
  const BODY_INSPECTION_EXEMPT = [
    "/api/security/review",   // receives code containing vuln patterns for analysis
    "/api/secrets/scan",      // receives code containing secret patterns
    "/api/pentest/run",       // receives attack payloads for self-scan
    "/api/github/webhook",    // receives GitHub payloads (may contain code diffs)
  ];
  const isBodyExempt = BODY_INSPECTION_EXEMPT.some((p) => pathname.startsWith(p));

  let bodyStr = "";
  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS" && !isBodyExempt) {
    try {
      const cloned = req.clone();
      bodyStr = await cloned.text();
    } catch {
      // ignore body read errors
    }
  }

  const threats = inspectRequest({
    url: pathname + search,
    method,
    headers,
    body: bodyStr,
    ip,
    userAgent,
  });

  // Log every detection to the DB (real)
  for (const t of threats) {
    await logThreat({
      type: t.type,
      sourceIp: ip,
      target: pathname,
      severity: t.severity,
      blocked: t.blocked,
      payload: t.payload,
      rule: t.rule,
      userAgent,
    });
  }

  // If any critical/high threat was blocked, deny the request
  const shouldBlock = threats.some((t) => t.blocked && (t.severity === "critical" || t.severity === "high"));
  if (shouldBlock) {
    return block(req, "request blocked by AmolOS: malicious payload detected");
  }

  // 4. Proceed with security headers
  const res = NextResponse.next();
  addHeaders(res);
  res.headers.set("x-ratelimit-limit", String(rl.limit));
  res.headers.set("x-ratelimit-remaining", String(rl.remaining));
  res.headers.set("x-sentinelos-inspected", String(threats.length));
  return res;
}

function addHeaders(res: NextResponse) {
  for (const [k, v] of Object.entries(SENTINELOS_HEADERS)) {
    res.headers.set(k, v);
  }
}

function block(req: NextRequest, reason: string) {
  if (req.headers.get("accept")?.includes("application/json") || req.nextUrl.pathname.startsWith("/api/")) {
    const res = NextResponse.json({ error: reason }, { status: 403 });
    addHeaders(res);
    return res;
  }
  const res = new NextResponse("Forbidden: " + reason, { status: 403 });
  addHeaders(res);
  return res;
}

function getClientIp(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  const xri = req.headers.get("x-real-ip");
  if (xri) return xri;
  return req.headers.get("x-client-ip") || "0.0.0.0";
}
