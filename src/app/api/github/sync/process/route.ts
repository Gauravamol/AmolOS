// AmolOS Phase 4 — Sync processor endpoint
//
//   POST /api/github/sync/process
//     Drains the next queued (or retrying-with-elapsed-backoff) sync job by
//     calling processNextSyncJob(). In production this is a background worker
//     polling the queue; in the cloud sandbox we expose it as an endpoint so
//     the UI (or a cron) can trigger processing.
//
//     Returns:
//       { processed: true, job: <SyncJob>, empty: false }  — drained one job
//       { processed: false, job: null, empty: true }        — queue empty
//
//     Auth: any authenticated user (the processor is a system operation, but
//     we don't expose it publicly). A platform.admin or integration.manage
//     holder is preferred; otherwise a project.manage holder can also trigger.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/sentinelos/identity";
import { processNextSyncJob } from "@/lib/sentinelos/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const identity = await requireAuth();
    const orgId = identity.organization?.id;
    if (!orgId) {
      return NextResponse.json({ error: "No active organization" }, { status: 400 });
    }

    const canTrigger =
      identity.isPlatformAdmin ||
      identity.permissions.has("integration.manage") ||
      identity.permissions.has("project.manage");
    if (!canTrigger) {
      return NextResponse.json(
        { error: "Forbidden — requires integration.manage or project.manage" },
        { status: 403 },
      );
    }

    const result = await processNextSyncJob();

    // If a job was processed, audit it (success or failure both count).
    if (result.processed && result.job) {
      const job = result.job;
      await db.auditLog.create({
        data: {
          organizationId: orgId,
          actorId: identity.user.id,
          actorLabel: identity.user.email,
          actorType: "user",
          action: "integration.manage",
          resource: `sync-job:${job.id}`,
          resourceId: job.id,
          result: job.status === "success" ? "success" : "error",
          metadata: JSON.stringify({
            status: job.status,
            attempts: job.attempts,
            maxAttempts: job.maxAttempts,
            lastError: job.lastError,
            stats: job.stats,
          }),
        },
      });
    }

    return NextResponse.json({
      ...result,
      message: result.processed
        ? result.job?.status === "success"
          ? `Sync job ${result.job.id} completed successfully.`
          : result.job?.status === "failed"
            ? `Sync job ${result.job.id} failed after ${result.job.attempts} attempts.`
            : result.job?.status === "retrying"
              ? `Sync job ${result.job.id} retrying (attempt ${result.job.attempts}/${result.job.maxAttempts}).`
              : `Sync job ${result.job.id} processed (status=${result.job.status}).`
        : "Queue empty — no jobs to process.",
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
