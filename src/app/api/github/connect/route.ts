// Connect a GitHub repository — stores repo metadata + generates a webhook secret.
// In production, this would also register the webhook via GitHub API using the
// user's OAuth token. In sandbox, the repo is stored ready for manual webhook config.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { randomBytes } from "node:crypto";
import { getIdentity, requirePermission } from "@/lib/sentinelos/identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const identity = await requirePermission("integration.manage");
    const body = await req.json().catch(() => ({}));
    const { fullName, githubId, projectId, private: isPrivate, defaultBranch, url } = body as {
      fullName?: string; githubId?: string; projectId?: string; private?: boolean; defaultBranch?: string; url?: string;
    };

    if (!fullName || !githubId) {
      return NextResponse.json({ error: "fullName and githubId required" }, { status: 400 });
    }

    const orgId = identity.organization?.id;
    if (!orgId) return NextResponse.json({ error: "no active organization" }, { status: 400 });

    const [owner, name] = fullName.split("/");
    const webhookSecret = randomBytes(32).toString("hex");

    // Upsert the repository
    const repo = await db.repository.upsert({
      where: { organizationId_fullName: { organizationId: orgId, fullName } },
      update: { githubId: String(githubId), owner, name, private: !!isPrivate, defaultBranch: defaultBranch || "main", url, lastSyncedAt: new Date(), connectedById: identity.user.id },
      create: {
        organizationId: orgId,
        githubId: String(githubId),
        fullName,
        owner,
        name,
        private: !!isPrivate,
        defaultBranch: defaultBranch || "main",
        url,
        webhookSecret,
        connectedById: identity.user.id,
        lastSyncedAt: new Date(),
      },
    });

    // Optionally link to a project
    if (projectId) {
      await db.project.update({ where: { id: projectId }, data: { repositoryId: repo.id, status: "connected", repo: fullName } });
    }

    await db.auditLog.create({
      data: {
        organizationId: orgId,
        actorId: identity.user.id,
        actorLabel: identity.user.email,
        actorType: "user",
        action: "integration.manage",
        resource: `repository:${fullName}`,
        result: "success",
        metadata: JSON.stringify({ repoId: repo.id, projectId }),
      },
    });

    return NextResponse.json({
      repository: repo,
      webhookUrl: `${new URL(req.url).origin}/api/github/webhook`,
      webhookSecret: repo.webhookSecret,
      note: "Configure this URL + secret in your GitHub repo settings → Webhooks.",
    });
  } catch (e: any) {
    if (e.status === 401) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (e.status === 403) return NextResponse.json({ error: "Forbidden — requires integration.manage" }, { status: 403 });
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

// List connected repositories
export async function GET() {
  try {
    const identity = await getIdentity();
    const orgId = identity?.organization?.id;
    const where = orgId ? { organizationId: orgId } : {};
    const repos = await db.repository.findMany({ where, orderBy: { createdAt: "desc" }, include: { projects: { select: { id: true, name: true, slug: true } } } });
    return NextResponse.json({ repositories: repos, authenticated: !!identity });
  } catch (e) {
    return NextResponse.json({ repositories: [], error: String(e) }, { status: 500 });
  }
}
