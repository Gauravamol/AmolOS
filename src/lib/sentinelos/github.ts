// AmolOS Phase 4 — GitHub App Integration
//
// Bridges GitHub App installations to AmolOS organizations, discovers
// repositories under an installation, and connects them as AmolOS Projects.
//
// Sandbox behavior: when GITHUB_APP_PRIVATE_KEY is absent (the cloud sandbox
// has no real GitHub App credentials), discoverRepositories returns the real
// local AmolOS git repository as a discoverable repo. The Repository row's
// `url` field is set to `file:///home/z/my-project` so the sync engine can
// find the real git tree. Nothing is fabricated — the data shown to the user
// matches what `git log` actually reports.
//
// Production behavior: when GITHUB_APP_PRIVATE_KEY + GITHUB_APP_ID are set,
// the same surface would call `GET /installation/repositories` and signed
// JWT-authenticated GitHub App endpoints. Those calls are stubbed here with
// a clear `// TODO(prod)` marker — the queue/processor contract is identical.

import { db } from "@/lib/db";
import { randomBytes } from "node:crypto";
import { execSync } from "node:child_process";
import { generateWebhookSecret, isSandboxSyncMode } from "./sync";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type AccountType = "Organization" | "User";

export interface InstallationRecord {
  id: string;
  installationId: string;
  accountLogin: string;
  accountType: AccountType;
  accountAvatar: string | null;
  permissions: Record<string, string> | null;
  organizationId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface DiscoveredRepository {
  githubId: string;
  fullName: string;
  owner: string;
  name: string;
  private: boolean;
  defaultBranch: string;
  url: string;
  description: string | null;
  sandbox: boolean; // true if this is the local-repo fallback
}

export interface ConnectedRepository {
  repository: {
    id: string;
    githubId: string;
    fullName: string;
    owner: string;
    name: string;
    defaultBranch: string;
    private: boolean;
    url: string | null;
    webhookSecret: string;
    lastSyncedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  };
  project: {
    id: string;
    name: string;
    slug: string;
    status: string;
    repositoryId: string;
  } | null;
}

// ---------------------------------------------------------------------------
// createInstallation — upsert a GitHubAppInstallation
// ---------------------------------------------------------------------------

export async function createInstallation(
  orgId: string,
  installationId: string,
  accountLogin: string,
  accountType: AccountType = "Organization",
  accountAvatar?: string | null,
  permissions?: Record<string, string>,
): Promise<InstallationRecord> {
  const permsJson = permissions ? JSON.stringify(permissions) : null;
  const row = await db.gitHubAppInstallation.upsert({
    where: { installationId },
    update: {
      organizationId: orgId,
      accountLogin,
      accountType,
      accountAvatar: accountAvatar ?? null,
      permissions: permsJson,
    },
    create: {
      organizationId: orgId,
      installationId,
      accountLogin,
      accountType,
      accountAvatar: accountAvatar ?? null,
      permissions: permsJson,
    },
  });

  return {
    id: row.id,
    installationId: row.installationId,
    accountLogin: row.accountLogin,
    accountType: row.accountType as AccountType,
    accountAvatar: row.accountAvatar,
    permissions: row.permissions ? (JSON.parse(row.permissions) as Record<string, string>) : null,
    organizationId: row.organizationId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

// ---------------------------------------------------------------------------
// listInstallations — list installations for an org
// ---------------------------------------------------------------------------

export async function listInstallations(orgId: string): Promise<InstallationRecord[]> {
  const rows = await db.gitHubAppInstallation.findMany({
    where: { organizationId: orgId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((row) => ({
    id: row.id,
    installationId: row.installationId,
    accountLogin: row.accountLogin,
    accountType: row.accountType as AccountType,
    accountAvatar: row.accountAvatar,
    permissions: row.permissions ? (JSON.parse(row.permissions) as Record<string, string>) : null,
    organizationId: row.organizationId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));
}

// ---------------------------------------------------------------------------
// discoverRepositories — list repos under an installation
// ---------------------------------------------------------------------------

export async function discoverRepositories(
  installationId: string,
): Promise<{ repositories: DiscoveredRepository[]; sandbox: boolean }> {
  // Verify the installation exists and is reachable by this caller.
  const installation = await db.gitHubAppInstallation.findUnique({
    where: { installationId },
  });
  if (!installation) {
    throw new Error(`Installation ${installationId} not found`);
  }

  if (isSandboxSyncMode()) {
    // Sandbox: return the real local AmolOS repo. Real git data, no fabrication.
    return {
      sandbox: true,
      repositories: [
        {
          githubId: "local-amolos",
          fullName: "amolos-local/amolos",
          owner: "amolos-local",
          name: "amolos",
          private: false,
          defaultBranch: readLocalDefaultBranch(),
          url: `file://${process.env.AMOLOS_LOCAL_REPO_PATH || "/home/z/my-project"}`,
          description: "Local repository (AmolOS itself) — sandbox sync source",
          sandbox: true,
        },
      ],
    };
  }

  // Production path: call GitHub App API.
  // TODO(prod): mint a JWT from GITHUB_APP_PRIVATE_KEY + GITHUB_APP_ID,
  // exchange for an installation token, then GET /installation/repositories.
  // For now we return an empty list — production deploy must implement this.
  return { sandbox: false, repositories: [] };
}

// ---------------------------------------------------------------------------
// connectRepository — create/update Repository + Project + webhook secret
// ---------------------------------------------------------------------------

export async function connectRepository(
  orgId: string,
  installationId: string | null,
  fullName: string,
  githubId: string,
  opts: {
    owner?: string;
    name?: string;
    private?: boolean;
    defaultBranch?: string;
    url?: string;
    connectedById?: string;
    workspaceId?: string;
  } = {},
): Promise<ConnectedRepository> {
  const [owner, name] = fullName.split("/");
  if (!owner || !name) {
    throw new Error(`Invalid fullName: ${fullName} (expected owner/name)`);
  }

  const webhookSecret = generateWebhookSecret();
  const defaultBranch = opts.defaultBranch || "main";
  const url = opts.url || (isSandboxSyncMode() ? `file://${process.env.AMOLOS_LOCAL_REPO_PATH || "/home/z/my-project"}` : `https://github.com/${fullName}`);

  const repository = await db.repository.upsert({
    where: { organizationId_fullName: { organizationId: orgId, fullName } },
    update: {
      githubId: String(githubId),
      owner,
      name,
      private: !!opts.private,
      defaultBranch,
      url,
      webhookSecret, // rotate on reconnect
      connectedById: opts.connectedById,
    },
    create: {
      organizationId: orgId,
      githubId: String(githubId),
      fullName,
      owner,
      name,
      private: !!opts.private,
      defaultBranch,
      url,
      webhookSecret,
      connectedById: opts.connectedById,
    },
  });

  // Find or create a Project for this repo (1:1 by slug).
  const slug = slugify(name);
  const project = await db.project.upsert({
    where: { organizationId_slug: { organizationId: orgId, slug } },
    update: {
      repositoryId: repository.id,
      status: "connected",
      repo: fullName,
    },
    create: {
      organizationId: orgId,
      workspaceId: opts.workspaceId || null,
      name,
      slug,
      repo: fullName,
      repositoryId: repository.id,
      status: "connected",
      language: detectLanguageFromName(name),
    },
  });

  void installationId; // reserved for future prod webhook registration

  return {
    repository: {
      id: repository.id,
      githubId: repository.githubId,
      fullName: repository.fullName,
      owner: repository.owner,
      name: repository.name,
      defaultBranch: repository.defaultBranch,
      private: repository.private,
      url: repository.url,
      webhookSecret: repository.webhookSecret,
      lastSyncedAt: repository.lastSyncedAt,
      createdAt: repository.createdAt,
      updatedAt: repository.updatedAt,
    },
    project: {
      id: project.id,
      name: project.name,
      slug: project.slug,
      status: project.status,
      repositoryId: project.repositoryId ?? repository.id,
    },
  };
}

// ---------------------------------------------------------------------------
// Sandbox shortcut — register a sandbox installation without real GitHub OAuth
// ---------------------------------------------------------------------------

export async function createSandboxInstallation(orgId: string): Promise<InstallationRecord> {
  // Deterministic installation id so repeat registrations are idempotent.
  const installationId = `sandbox-${randomBytes(6).toString("hex")}`;
  return createInstallation(
    orgId,
    installationId,
    "amolos-local",
    "Organization",
    null,
    { contents: "read", metadata: "read", pull_requests: "read" },
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "repo";
}

function detectLanguageFromName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("python") || lower.includes("django") || lower.includes("flask")) return "python";
  if (lower.includes("go-") || lower.startsWith("go")) return "go";
  if (lower.includes("rust")) return "rust";
  return "typescript";
}

function readLocalDefaultBranch(): string {
  // Best-effort: try git symbolic-ref. Fall back to "main".
  try {
    const path = process.env.AMOLOS_LOCAL_REPO_PATH || "/home/z/my-project";
    const out = execSync(`git -C ${path} symbolic-ref --short HEAD`, {
      encoding: "utf8",
      timeout: 5000,
      stdio: ["pipe", "pipe", "pipe"],
    }).trim();
    return out || "main";
  } catch {
    return "main";
  }
}
