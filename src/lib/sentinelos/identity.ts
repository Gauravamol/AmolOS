// AmolOS Identity Context — session resolution + permission enforcement.
//
// Design principle: PUBLIC ACCESS CONTINUES TO WORK.
// The product is explorable without login. Authentication UNLOCKS advanced capabilities.
//
//   getIdentity()  → { user, org, membership } | null   (null = public/anonymous)
//   requireAuth()  → throws 401 if not authenticated
//   requirePermission(action) → resolves identity + org + role, throws 403 if denied
//   hasPermission(action)     → boolean (never throws)
//
// Tenant isolation: when an identity is resolved, all repo queries are automatically
// scoped to the user's active organization. Public requests use the platform-level
// (null org) context — they see AmolOS protecting itself.

import { db } from "@/lib/db";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";

export interface Identity {
  user: {
    id: string;
    email: string;
    name: string | null;
    avatarUrl: string | null;
  };
  organization: {
    id: string;
    name: string;
    slug: string;
    plan: string;
  } | null;
  membership: {
    roleId: string;
    roleSlug: string;
    roleWeight: number;
  } | null;
  permissions: Set<string>;
  isPlatformAdmin: boolean;
}

const SESSION_COOKIE = "amolos_session";
const ANON_SESSION_COOKIE = "amolos_anon";

/**
 * Resolve the current identity from the session cookie.
 * Returns null for public/anonymous access — does NOT throw.
 */
export async function getIdentity(): Promise<Identity | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const tokenHash = sha256(token);
  const session = await db.session.findUnique({
    where: { tokenHash },
    include: { user: true },
  });
  if (!session) return null;
  if (session.expiresAt < new Date()) return null;

  // Update lastUsed (fire-and-forget)
  db.session.update({ where: { id: session.id }, data: { lastUsedAt: new Date() } }).catch(() => {});

  // Resolve active org + membership
  let org: Identity["organization"] = null;
  let membership: Identity["membership"] = null;
  let permissions = new Set<string>();
  let isPlatformAdmin = false;

  if (session.user.activeOrgId) {
    const mem = await db.membership.findUnique({
      where: { userId_organizationId: { userId: session.user.id, organizationId: session.user.activeOrgId } },
      include: { role: { include: { permissions: { include: { permission: true } } } }, organization: true },
    });
    if (mem && mem.status === "active") {
      org = { id: mem.organization.id, name: mem.organization.name, slug: mem.organization.slug, plan: mem.organization.plan };
      membership = { roleId: mem.roleId, roleSlug: mem.role.slug, roleWeight: mem.role.weight };
      for (const rp of mem.role.permissions) permissions.add(rp.permission.action);
      if (permissions.has("platform.admin")) isPlatformAdmin = true;
    }
  }

  return {
    user: {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
      avatarUrl: session.user.avatarUrl,
    },
    organization: org,
    membership,
    permissions,
    isPlatformAdmin,
  };
}

/**
 * Resolve the organization context for a request.
 * - Authenticated user → their active org (tenant isolation).
 * - Public/anonymous → null (platform-level; sees AmolOS protecting itself).
 * - Explicit orgSlug param → switch context if the user is a member.
 */
export async function getOrgContext(orgSlug?: string | null): Promise<string | null> {
  const identity = await getIdentity();
  if (!identity) return null; // public → platform-level

  if (orgSlug && identity.isPlatformAdmin) {
    // Platform admin can view any org
    const org = await db.organization.findUnique({ where: { slug: orgSlug } });
    return org?.id || null;
  }

  return identity.organization?.id || null;
}

/**
 * Require authentication. Throws a 401-shaped error if not authenticated.
 */
export async function requireAuth(): Promise<Identity> {
  const identity = await getIdentity();
  if (!identity) {
    const err = new Error("UNAUTHORIZED");
    (err as any).status = 401;
    throw err;
  }
  return identity;
}

/**
 * Require a specific permission action in the current org context.
 * Throws 401 (not authed) or 403 (forbidden) shaped errors.
 */
export async function requirePermission(action: string): Promise<Identity> {
  const identity = await requireAuth();
  if (identity.isPlatformAdmin) return identity;
  if (!identity.permissions.has(action)) {
    const err = new Error("FORBIDDEN");
    (err as any).status = 403;
    throw err;
  }
  return identity;
}

/**
 * Boolean check — never throws. For conditional UI / soft gates.
 */
export async function hasPermission(action: string): Promise<boolean> {
  const identity = await getIdentity();
  if (!identity) return false;
  if (identity.isPlatformAdmin) return true;
  return identity.permissions.has(action);
}

// ---------- Session creation (called by the OAuth/email login flow) ----------

export async function createSession(opts: {
  userId: string;
  ipAddress?: string;
  userAgent?: string;
  deviceLabel?: string;
  platform?: string;
  browser?: string;
  location?: string;
}): Promise<{ token: string; expiresAt: Date }> {
  const token = generateToken();
  const tokenHash = sha256(token);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
  await db.session.create({
    data: {
      userId: opts.userId,
      tokenHash,
      ipAddress: opts.ipAddress,
      userAgent: opts.userAgent,
      deviceLabel: opts.deviceLabel,
      platform: opts.platform,
      browser: opts.browser,
      location: opts.location,
      expiresAt,
    },
  });
  await db.user.update({ where: { id: opts.userId }, data: { lastLoginAt: new Date(), lastLoginIp: opts.ipAddress } });
  return { token, expiresAt };
}

export async function destroySession(token: string): Promise<void> {
  const tokenHash = sha256(token);
  await db.session.deleteMany({ where: { tokenHash } }).catch(() => {});
}

export const SESSION_COOKIE_NAME = SESSION_COOKIE;

// ---------- helpers ----------

function sha256(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

function generateToken(): string {
  return randomBytes(32).toString("hex");
}

/**
 * Parse a user-agent string into a device label + platform + browser.
 * Lightweight — no external dep.
 */
export function parseUserAgent(ua: string | null | undefined): { deviceLabel: string; platform: string; browser: string } {
  if (!ua) return { deviceLabel: "Unknown device", platform: "unknown", browser: "unknown" };
  const platform = /iPhone|iPad/.test(ua) ? "ios" : /Mac/.test(ua) ? "macos" : /Windows/.test(ua) ? "windows" : /Android/.test(ua) ? "android" : /Linux/.test(ua) ? "linux" : "unknown";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "unknown";
  const deviceLabel = `${platform === "ios" ? "iPhone" : platform === "macos" ? "Mac" : platform === "windows" ? "PC" : platform === "android" ? "Android" : "Device"} · ${browser}`;
  return { deviceLabel, platform, browser };
}
