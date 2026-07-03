// AmolOS Phase 4 — GitHub App Installation endpoints
//
//   POST /api/github/installation
//     Body: { installationId, accountLogin, accountType, accountAvatar, permissions }
//     Sandbox shortcut: { sandbox: true } → creates an "amolos-local" installation
//     without real GitHub OAuth, so the flow is exercisable in the cloud sandbox.
//     Permission-gated: integration.manage
//
//   GET /api/github/installation
//     Lists installations for the caller's active org.
//     Public access allowed (read-only) — returns empty list for anonymous.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getIdentity, requirePermission } from "@/lib/sentinelos/identity";
import {
  createInstallation,
  createSandboxInstallation,
  listInstallations,
  fetchAndStoreInstallation,
  getInstallUrl,
  hasGitHubApp,
  type AccountType,
} from "@/lib/sentinelos/github";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const identity = await requirePermission("integration.manage");
    const orgId = identity.organization?.id;
    if (!orgId) {
      return NextResponse.json({ error: "No active organization" }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const { sandbox } = body as { sandbox?: boolean };

    let installation;
    let sandboxCreated = false;

    if (sandbox) {
      // Sandbox shortcut — no real GitHub OAuth needed.
      installation = await createSandboxInstallation(orgId);
      sandboxCreated = true;
    } else if (hasGitHubApp() && body.installationId) {
      // Real path — fetch installation metadata from GitHub and store it
      installation = await fetchAndStoreInstallation(orgId, String(body.installationId));
    } else {
      const { installationId, accountLogin, accountType, accountAvatar, permissions } = body as {
        installationId?: string;
        accountLogin?: string;
        accountType?: AccountType;
        accountAvatar?: string;
        permissions?: Record<string, string>;
      };
      if (!installationId || !accountLogin) {
        return NextResponse.json(
          { error: "installationId and accountLogin are required (or pass { sandbox: true })" },
          { status: 400 },
        );
      }
      installation = await createInstallation(
        orgId,
        String(installationId),
        accountLogin,
        accountType || "Organization",
        accountAvatar,
        permissions,
      );
    }

    await db.auditLog.create({
      data: {
        organizationId: orgId,
        actorId: identity.user.id,
        actorLabel: identity.user.email,
        actorType: "user",
        action: "integration.manage",
        resource: `github-installation:${installation.installationId}`,
        resourceId: installation.id,
        result: "success",
        metadata: JSON.stringify({
          accountLogin: installation.accountLogin,
          sandbox: sandboxCreated,
        }),
      },
    });

    return NextResponse.json({
      installation,
      sandbox: sandboxCreated,
      message: sandboxCreated
        ? "Sandbox installation created — discover repositories next."
        : "GitHub App installation registered.",
    });
  } catch (e: any) {
    if (e?.status === 401) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (e?.status === 403) {
      return NextResponse.json(
        { error: "Forbidden — requires integration.manage" },
        { status: 403 },
      );
    }
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}

export async function GET() {
  try {
    const identity = await getIdentity();
    const orgId = identity?.organization?.id;
    if (!orgId) {
      return NextResponse.json({ installations: [], authenticated: false });
    }
    const installations = await listInstallations(orgId);
    return NextResponse.json({
      installations,
      authenticated: true,
      installUrl: hasGitHubApp() ? getInstallUrl() : null,
      sandbox: !hasGitHubApp(),
    });
  } catch (e: any) {
    return NextResponse.json(
      { installations: [], error: String(e?.message || e) },
      { status: 500 },
    );
  }
}
