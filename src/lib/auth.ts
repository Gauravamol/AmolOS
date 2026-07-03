// AmolOS authentication configuration.
//
// Primary: GitHub OAuth (NextAuth v4 GitHubProvider).
// Secondary: Google OAuth (GoogleProvider).
// Fallback: Dev-login (sandbox only) — creates a real session for the seeded owner.
//
// When GITHUB_ID/GITHUB_SECRET are absent, the OAuth providers are omitted and
// only dev-login is available (clearly labeled in the UI). The moment real
// credentials are added to .env, the OAuth buttons activate.

import type { NextAuthOptions } from "next-auth";
import GitHubProvider from "next-auth/providers/github";
import GoogleProvider from "next-auth/providers/google";
import { db } from "@/lib/db";
import { createHash, randomBytes } from "node:crypto";
import { createSession } from "@/lib/sentinelos/identity";

const hasGitHub = !!process.env.GITHUB_ID && !!process.env.GITHUB_SECRET;
const hasGoogle = !!process.env.GOOGLE_ID && !!process.env.GOOGLE_SECRET;

export const authOptions: NextAuthOptions = {
  providers: [
    ...(hasGitHub
      ? [
          GitHubProvider({
            clientId: process.env.GITHUB_ID!,
            clientSecret: process.env.GITHUB_SECRET!,
            authorization: { params: { scope: "read:user user:email repo" } },
          }),
        ]
      : []),
    ...(hasGoogle
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_ID!,
            clientSecret: process.env.GOOGLE_SECRET!,
          }),
        ]
      : []),
  ].filter(Boolean) as NextAuthOptions["providers"],

  session: { strategy: "jwt" },

  callbacks: {
    async signIn({ user, account, profile }) {
      if (!user.email) return false;
      // Upsert the User + OAuthAccount (link by email).
      // The user remains a single human across providers.
      let dbUser = await db.user.findUnique({ where: { email: user.email } });
      if (!dbUser) {
        dbUser = await db.user.create({
          data: {
            email: user.email,
            name: user.name,
            avatarUrl: user.image,
            status: "active",
            // Assign to the default org if one exists
            activeOrgId: await getDefaultOrgId(),
          },
        });
        // Create a membership with the default "developer" role
        await assignDefaultMembership(dbUser.id);
      } else {
        // Update name/avatar if changed
        await db.user.update({
          where: { id: dbUser.id },
          data: { name: user.name || dbUser.name, avatarUrl: user.image || dbUser.avatarUrl, lastLoginAt: new Date() },
        });
      }

      // Upsert the OAuthAccount link
      if (account?.provider && account.providerAccountId) {
        const existing = await db.oAuthAccount.findUnique({
          where: { provider_providerAccountId: { provider: account.provider, providerAccountId: account.providerAccountId } },
        });
        if (!existing) {
          await db.oAuthAccount.create({
            data: {
              userId: dbUser.id,
              provider: account.provider,
              providerAccountId: account.providerAccountId,
              username: (profile as any)?.login || user.email,
              avatarUrl: user.image,
              profileUrl: (profile as any)?.html_url,
              scopes: JSON.stringify(account.scope?.split(" ") || []),
              accessTokenHash: account.access_token ? sha256(account.access_token) : null,
              refreshTokenHash: account.refresh_token ? sha256(account.refresh_token) : null,
              tokenExpiresAt: account.expires_at ? new Date(account.expires_at * 1000) : null,
              lastSyncedAt: new Date(),
            },
          });
        } else {
          // Update tokens on re-login
          await db.oAuthAccount.update({
            where: { id: existing.id },
            data: {
              accessTokenHash: account.access_token ? sha256(account.access_token) : existing.accessTokenHash,
              refreshTokenHash: account.refresh_token ? sha256(account.refresh_token) : existing.refreshTokenHash,
              tokenExpiresAt: account.expires_at ? new Date(account.expires_at * 1000) : existing.tokenExpiresAt,
              lastSyncedAt: new Date(),
            },
          });
        }
      }

      return true;
    },

    async jwt({ token, user }) {
      if (user) {
        token.userId = (user as any).id;
      }
      return token;
    },

    async session({ session, token }) {
      if (token.userId && session.user) {
        (session.user as any).id = token.userId;
      }
      return session;
    },
  },

  pages: {
    signIn: "/",
  },
};

// ---------- Dev-login (sandbox fallback) ----------

/**
 * Create a real session for the seeded owner, without OAuth.
 * Used when GitHub/Google credentials are not configured (sandbox/preview).
 * Creates a real Session row + sets the amolos_session cookie.
 * Returns the token to be set as an httpOnly cookie by the route handler.
 */
export async function devLogin(ipAddress?: string, userAgent?: string): Promise<{ token: string; expiresAt: Date; user: { id: string; email: string; name: string | null } }> {
  // Production guard: block by default, allow explicit opt-in via ALLOW_DEV_LOGIN=true.
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEV_LOGIN !== "true") {
    throw new Error("devLogin is disabled in production");
  }
  // Find or create the dev owner
  let user = await db.user.findUnique({ where: { email: "owner@amolos.dev" } });
  if (!user) {
    user = await db.user.create({
      data: { email: "owner@amolos.dev", name: "Amol", status: "active", activeOrgId: await getDefaultOrgId() },
    });
    await assignDefaultMembership(user.id);
  }

  const { token, expiresAt } = await createSession({
    userId: user.id,
    ipAddress,
    userAgent,
    deviceLabel: "Development session",
  });

  return { token, expiresAt, user: { id: user.id, email: user.email, name: user.name } };
}

export async function destroyDevSession(token: string): Promise<void> {
  const { destroySession } = await import("@/lib/sentinelos/identity");
  await destroySession(token);
}

export function hasOAuthConfigured(): boolean {
  return hasGitHub || hasGoogle;
}

// ---------- helpers ----------

async function getDefaultOrgId(): Promise<string | undefined> {
  const org = await db.organization.findUnique({ where: { slug: "amolos" } });
  return org?.id;
}

async function assignDefaultMembership(userId: string): Promise<void> {
  const org = await db.organization.findUnique({ where: { slug: "amolos" } });
  if (!org) return;
  const role = await db.role.findFirst({ where: { slug: "org-owner", organizationId: null } });
  if (!role) return;
  const existing = await db.membership.findUnique({ where: { userId_organizationId: { userId, organizationId: org.id } } });
  if (existing) return;
  await db.membership.create({
    data: { userId, organizationId: org.id, roleId: role.id, status: "active", joinedAt: new Date() },
  });
}

function sha256(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

export { SESSION_COOKIE_NAME } from "@/lib/sentinelos/identity";
