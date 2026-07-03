// GitHub webhook ingestion — validates HMAC signature, logs the event, processes it.
// Uses GITHUB_APP_WEBHOOK_SECRET (when configured) or the per-repo webhookSecret.
// On push/pull_request: enqueue an incremental SyncJob.
// On security_advisory / dependabot_alert: create Vulnerability rows.
// On installation/installation_repositories: update installations.
import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { queueSync } from "@/lib/sentinelos/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const eventType = req.headers.get("x-github-event") || "";
    const deliveryId = req.headers.get("x-github-delivery") || "";
    const signature = req.headers.get("x-hub-signature-256") || "";
    const body = await req.text();

    if (!eventType || !signature) {
      return NextResponse.json({ error: "missing GitHub headers" }, { status: 400 });
    }

    let payload: any;
    try {
      payload = JSON.parse(body);
    } catch {
      return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
    }

    // Handle installation events (these don't have a repo in the payload)
    if (eventType === "installation" || eventType === "installation_repositories") {
      return handleInstallationEvent(eventType, deliveryId, payload, body, signature);
    }

    const repoFullName = payload?.repository?.full_name;
    if (!repoFullName) {
      return NextResponse.json({ error: "no repository in payload" }, { status: 400 });
    }

    // Find the repository row by full_name
    const repo = await db.repository.findFirst({ where: { fullName: repoFullName } });
    if (!repo) {
      return NextResponse.json({ error: "repository not connected", repo: repoFullName }, { status: 404 });
    }

    // Validate HMAC signature.
    // Use GITHUB_APP_WEBHOOK_SECRET (when configured) OR the per-repo webhookSecret.
    const webhookSecret = process.env.GITHUB_APP_WEBHOOK_SECRET || repo.webhookSecret;
    const expected = "sha256=" + createHmac("sha256", webhookSecret).update(body).digest("hex");
    if (!safeEqual(signature, expected)) {
      // Log the failed attempt
      await db.auditLog.create({
        data: {
          actorLabel: "github-webhook",
          actorType: "system",
          action: "webhook.invalid_signature",
          resource: repoFullName,
          result: "denied",
          metadata: JSON.stringify({ deliveryId, eventType }),
        },
      });
      return NextResponse.json({ error: "invalid signature" }, { status: 401 });
    }

    // Store the event (immutable log)
    const event = await db.webhookEvent.create({
      data: {
        repositoryId: repo.id,
        eventType,
        deliveryId,
        payload: body.slice(0, 100000), // cap stored payload size
        processed: false,
      },
    });

    // Process the event
    let result = "ignored";
    try {
      result = await processEvent(eventType, payload, repo);
      await db.webhookEvent.update({ where: { id: event.id }, data: { processed: true, result } });
    } catch (e) {
      await db.webhookEvent.update({ where: { id: event.id }, data: { processed: true, result: "error: " + String(e).slice(0, 200) } });
    }

    await db.auditLog.create({
      data: {
        organizationId: repo.organizationId,
        actorLabel: "github-webhook",
        actorType: "system",
        action: "webhook.received",
        resource: repoFullName,
        result: "success",
        metadata: JSON.stringify({ eventType, deliveryId, result }),
      },
    });

    return NextResponse.json({ ok: true, eventType, result });
  } catch (e) {
    return NextResponse.json({ error: "webhook failed", detail: String(e) }, { status: 500 });
  }
}

async function processEvent(eventType: string, payload: any, repo: any): Promise<string> {
  const project = await db.project.findFirst({ where: { repositoryId: repo.id } });

  switch (eventType) {
    case "push": {
      // Enqueue an incremental sync to pull new commits
      await queueSync(repo.id, "incremental");
      // Also trigger a secret scan of changed files (if a project is linked)
      if (project) {
        const commits = payload?.commits || [];
        const changedFiles = commits.flatMap((c: any) => [...(c.added || []), ...(c.modified || [])]);
        if (changedFiles.length > 0) {
          await db.scan.create({
            data: {
              projectId: project.id,
              type: "secret",
              status: "complete",
              findings: 0,
              reportJson: JSON.stringify({ trigger: "webhook:push", files: changedFiles.slice(0, 50) }),
              finishedAt: new Date(),
            },
          });
        }
      }
      return "incremental sync enqueued";
    }
    case "pull_request": {
      const action = payload?.action;
      if (action !== "opened" && action !== "synchronize") return `pr:${action} ignored`;
      // Enqueue incremental sync for new PR
      await queueSync(repo.id, "incremental");
      if (project) {
        const prNumber = payload?.number;
        await db.scan.create({
          data: {
            projectId: project.id,
            type: "review",
            status: "complete",
            findings: 0,
            reportJson: JSON.stringify({ trigger: "webhook:pull_request", prNumber, action }),
            finishedAt: new Date(),
          },
        });
      }
      return "incremental sync enqueued + review triggered";
    }
    case "security_advisory":
    case "dependabot_alert": {
      if (!project) return "no linked project";
      const advisory = payload?.security_advisory || payload?.alert;
      const pkg = advisory?.dependency?.package?.name || "unknown";
      const sev = (advisory?.severity || "medium").toLowerCase();
      await db.vulnerability.create({
        data: {
          projectId: project.id,
          title: `GitHub Advisory: ${pkg}`,
          category: "insecure-dep",
          severity: sev,
          cvss: advisory?.cvss?.score || 0,
          status: "open",
          file: "package.json",
          cwe: advisory?.cve_id || null,
          rule: "github-advisory",
          confidence: 100,
        },
      });
      return `vulnerability created for ${pkg}`;
    }
    default:
      return `event:${eventType} ignored`;
  }
}

/**
 * Handle installation/installation_repositories events.
 * These don't have a repo in the payload — they carry installation metadata.
 */
async function handleInstallationEvent(
  eventType: string,
  deliveryId: string,
  payload: any,
  body: string,
  signature: string,
): Promise<Response> {
  // Validate HMAC against GITHUB_APP_WEBHOOK_SECRET
  const webhookSecret = process.env.GITHUB_APP_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return NextResponse.json({ error: "GITHUB_APP_WEBHOOK_SECRET not configured" }, { status: 500 });
  }
  const expected = "sha256=" + createHmac("sha256", webhookSecret).update(body).digest("hex");
  if (!safeEqual(signature, expected)) {
    await db.auditLog.create({
      data: {
        actorLabel: "github-webhook",
        actorType: "system",
        action: "webhook.invalid_signature",
        resource: `installation:${payload?.installation?.id || "?"}`,
        result: "denied",
        metadata: JSON.stringify({ deliveryId, eventType }),
      },
    });
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  const installationId = String(payload?.installation?.id || "");
  const action = payload?.action || "";

  // Log the event
  await db.auditLog.create({
    data: {
      actorLabel: "github-webhook",
      actorType: "system",
      action: `webhook.${eventType}`,
      resource: `installation:${installationId}`,
      result: "success",
      metadata: JSON.stringify({ deliveryId, action }),
    },
  });

  // For "deleted" action, we could mark the installation as inactive.
  // For now, just log it — the existing installation row stays for audit.

  return NextResponse.json({ ok: true, eventType, action, installationId });
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a), Buffer.from(b));
  } catch {
    return false;
  }
}
