// AmolOS Phase 4 — Repository discovery + connect endpoints
//
//   GET /api/github/repositories?installationId=<id>
//     Discovers repositories under a GitHub App installation.
//     Sandbox: returns the real local AmolOS repo (file:// URL).
//     Production: would call GET /installation/repositories via the App.
//     Public read-only allowed; the caller's org gates which installations
//     they can browse.
//
//   POST /api/github/repositories
//     Body: { installationId, fullName, githubId, owner?, name?, private?,
//             defaultBranch?, url?, workspaceId? }
//     Connects a discovered repository: creates Repository + Project
//     (status "connected") + generates webhookSecret, then queues an
//     initial "full" sync job so the UI can watch the processor drain it.
//     Permission-gated: integration.manage
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getIdentity, requirePermission } from "@/lib/sentinelos/identity";
import { connectRepository, discoverRepositories } from "@/lib/sentinelos/github";
import { queueSync } from "@/lib/sentinelos/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const identity = await getIdentity();
    const orgId = identity?.organization?.id;
    if (!orgId) {
      return NextResponse.json({
        repositories: [],
        sandbox: true,
        authenticated: false,
        message: "Sign in to register an installation and connect repositories.",
      });
    }

    const { searchParams } = new URL(req.url);
    const installationId = searchParams.get("installationId");
    if (!installationId) {
      return NextResponse.json(
        { error: "installationId query parameter required" },
        { status: 400 },
      );
    }

    // Verify the installation belongs to this org (tenant isolation).
    const installation = await db.gitHubAppInstallation.findUnique({
      where: { installationId },
    });
    if (!installation || installation.organizationId !== orgId) {
      return NextResponse.json({ error: "Installation not found in this org" }, { status: 404 });
    }

    const { repositories, sandbox } = await discoverRepositories(installationId);
    return NextResponse.json({
      repositories,
      sandbox,
      authenticated: true,
      installation: {
        id: installation.id,
        installationId: installation.installationId,
        accountLogin: installation.accountLogin,
      },
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: String(e?.message || e), repositories: [] },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const identity = await requirePermission("integration.manage");
    const orgId = identity.organization?.id;
    if (!orgId) {
      return NextResponse.json({ error: "No active organization" }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const { installationId, fullName, githubId, owner, name, private: isPrivate, defaultBranch, url, workspaceId } =
      body as {
        installationId?: string;
        fullName?: string;
        githubId?: string;
        owner?: string;
        name?: string;
        private?: boolean;
        defaultBranch?: string;
        url?: string;
        workspaceId?: string;
      };

    if (!fullName || !githubId) {
      return NextResponse.json(
        { error: "fullName and githubId are required" },
        { status: 400 },
      );
    }
    if (installationId) {
      // Verify installation ownership.
      const installation = await db.gitHubAppInstallation.findUnique({
        where: { installationId },
      });
      if (!installation || installation.organizationId !== orgId) {
        return NextResponse.json(
          { error: "Installation not found in this org" },
          { status: 404 },
        );
      }
    }

    const connected = await connectRepository(orgId, installationId || null, fullName, String(githubId), {
      owner,
      name,
      private: isPrivate,
      defaultBranch,
      url,
      connectedById: identity.user.id,
      workspaceId,
    });

    // Look up the installation's DB id (the GitHub installationId string is
    // unique on GitHubAppInstallation, but the SyncJob FK references the DB
    // cuid `id` — not the GitHub string).
    let installationDbId: string | undefined;
    if (installationId) {
      const installation = await db.gitHubAppInstallation.findUnique({
        where: { installationId },
        select: { id: true },
      });
      installationDbId = installation?.id;
    }

    // Queue an initial full sync so the UI can watch the processor drain it.
    const { job } = await queueSync(connected.repository.id, "full", installationDbId);

    await db.auditLog.create({
      data: {
        organizationId: orgId,
        actorId: identity.user.id,
        actorLabel: identity.user.email,
        actorType: "user",
        action: "integration.manage",
        resource: `repository:${fullName}`,
        resourceId: connected.repository.id,
        result: "success",
        metadata: JSON.stringify({
          projectId: connected.project?.id,
          syncJobId: job.id,
          sandbox: url?.startsWith("file://") ?? false,
        }),
      },
    });

    return NextResponse.json({
      ...connected,
      syncJob: job,
      message: `Repository ${fullName} connected. Initial sync queued (job ${job.id}).`,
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
