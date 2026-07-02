// AmolOS Phase 4 — Sync queue + status endpoints
//
//   POST /api/github/sync
//     Body: { repositoryId, type? }
//     Queues a sync job. Permission-gated: integration.manage OR project.manage.
//
//   GET /api/github/sync?repositoryId=<id>
//     Returns sync status (latest job + commit/pr/contributor counts).
//     Public read-only — no permission required.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  getIdentity,
  hasPermission,
  requireAuth,
} from "@/lib/sentinelos/identity";
import { getSyncStatus, queueSync, type SyncJobType } from "@/lib/sentinelos/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    // Either integration.manage OR project.manage may queue a sync.
    const identity = await requireAuth();
    const orgId = identity.organization?.id;
    if (!orgId) {
      return NextResponse.json({ error: "No active organization" }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const { repositoryId, type } = body as { repositoryId?: string; type?: SyncJobType };

    if (!repositoryId) {
      return NextResponse.json({ error: "repositoryId is required" }, { status: 400 });
    }
    if (type && type !== "full" && type !== "incremental") {
      return NextResponse.json(
        { error: `Invalid type '${type}' — must be 'full' or 'incremental'` },
        { status: 400 },
      );
    }

    // Verify the repo belongs to the caller's org (tenant isolation).
    const repo = await db.repository.findUnique({ where: { id: repositoryId } });
    if (!repo || repo.organizationId !== orgId) {
      return NextResponse.json({ error: "Repository not found in this org" }, { status: 404 });
    }

    const canManageIntegration = identity.isPlatformAdmin || identity.permissions.has("integration.manage");
    const canManageProject = identity.isPlatformAdmin || identity.permissions.has("project.manage");
    if (!canManageIntegration && !canManageProject) {
      return NextResponse.json(
        { error: "Forbidden — requires integration.manage or project.manage" },
        { status: 403 },
      );
    }

    const { job, queued } = await queueSync(
      repositoryId,
      type || "incremental",
      // Installation linkage if the repo was connected via an installation.
      undefined,
    );

    await db.auditLog.create({
      data: {
        organizationId: orgId,
        actorId: identity.user.id,
        actorLabel: identity.user.email,
        actorType: "user",
        action: "integration.manage",
        resource: `sync-job:${job.id}`,
        resourceId: job.id,
        result: "success",
        metadata: JSON.stringify({
          repositoryId,
          type: job.type,
          coalesced: !queued,
        }),
      },
    });

    return NextResponse.json({
      job,
      queued,
      message: queued
        ? `Sync job queued (${job.type}). Call POST /api/github/sync/process to drain.`
        : "A queued/retrying job already exists for this repository — coalesced.",
    });
  } catch (e: any) {
    if (e?.status === 401) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (e?.status === 403) {
      return NextResponse.json(
        { error: "Forbidden — requires integration.manage or project.manage" },
        { status: 403 },
      );
    }
    return NextResponse.json({ error: String(e?.message || e) }, { status: 500 });
  }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const repositoryId = searchParams.get("repositoryId");
    if (!repositoryId) {
      return NextResponse.json(
        { error: "repositoryId query parameter required" },
        { status: 400 },
      );
    }

    // Tenant isolation: if authenticated, the repo must belong to the caller's org.
    const identity = await getIdentity();
    if (identity?.organization) {
      const repo = await db.repository.findUnique({
        where: { id: repositoryId },
        select: { organizationId: true, fullName: true },
      });
      if (!repo) {
        return NextResponse.json({ error: "Repository not found" }, { status: 404 });
      }
      if (repo.organizationId !== identity.organization.id && !identity.isPlatformAdmin) {
        return NextResponse.json({ error: "Repository not found in this org" }, { status: 404 });
      }
    }

    const status = await getSyncStatus(repositoryId);
    return NextResponse.json({ ...status, authenticated: !!identity });
  } catch (e: any) {
    return NextResponse.json(
      { error: String(e?.message || e) },
      { status: 500 },
    );
  }
}

// Re-export for use elsewhere if needed; keeps the import surface tidy.
export { hasPermission };
