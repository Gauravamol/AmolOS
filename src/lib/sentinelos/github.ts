// AmolOS — GitHub App Integration (REAL)
//
// When GITHUB_APP_ID + GITHUB_APP_PRIVATE_KEY are configured, this module:
//   - Mints RS256 JWTs signed with the app private key
//   - Exchanges them for installation access tokens (cached ~1hr)
//   - Discovers real repositories via GET /installation/repositories
//   - Connects repos as AmolOS Projects (tenant-scoped)
//
// When GitHub App env is ABSENT, the existing sandbox behavior is preserved
// (local file:// sync against the real AmolOS git repo). Never crashes if
// unconfigured — degrades to sandbox with a clear log.

import { db } from "@/lib/db";
import { createSign, randomBytes } from "node:crypto";
import { execSync } from "node:child_process";
import { generateWebhookSecret, isSandboxSyncMode } from "./sync";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

export function hasGitHubApp(): boolean {
  return !!(process.env.GITHUB_APP_ID && process.env.GITHUB_APP_PRIVATE_KEY);
}

function getPrivateKey(): string {
  let key = process.env.GITHUB_APP_PRIVATE_KEY || "";
  // Handle \n-escaped single-line form
  if (key.includes("\\n")) {
    key = key.replace(/\\n/g, "\n");
  }
  return key;
}

const GITHUB_API = "https://api.github.com";
const USER_AGENT = "AmolOS";
const ACCEPT = "application/vnd.github+json";
const API_VERSION = "2022-11-28";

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
  sandbox: boolean;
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
// Task 2 — App JWT minting (RS256 via node:crypto)
// ---------------------------------------------------------------------------

/**
 * Mint a GitHub App JWT signed with RS256.
 * Claims: iss = GITHUB_APP_ID, iat = now - 60s, exp = now + 540s (max 10 min).
 * Uses node:crypto's createSign — no external dependency.
 */
export function createAppJwt(): string {
  const appId = process.env.GITHUB_APP_ID;
  const privateKey = getPrivateKey();
  if (!appId || !privateKey) {
    throw new Error("GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY must be set");
  }

  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: appId,
    iat: now - 60,
    exp: now + 540,
  };

  // Encode JWT header + payload (base64url, no padding)
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = base64url(JSON.stringify(payload));
  const signingInput = `${header}.${body}`;

  const signer = createSign("RSA-SHA256");
  signer.update(signingInput);
  const signature = signer.sign(privateKey);

  return `${signingInput}.${base64url(signature.toString("base64"))}`;
}

function base64url(s: string): string {
  return Buffer.from(s).toString("base64url");
}

// ---------------------------------------------------------------------------
// Task 3 — Installation access tokens (with caching)
// ---------------------------------------------------------------------------

interface CachedToken {
  token: string;
  expiresAt: Date;
}

const tokenCache = new Map<string, CachedToken>();
let tokenMintCount = 0; // for test/verification

/**
 * Get an installation access token. Cached until ~5 min before expiry.
 * Uses the App JWT to POST to /app/installations/{id}/access_tokens.
 */
export async function getInstallationToken(installationId: string): Promise<string> {
  // Check cache — reuse until 5 min before expiry
  const cached = tokenCache.get(installationId);
  if (cached) {
    const fiveMinFromNow = new Date(Date.now() + 5 * 60 * 1000);
    if (cached.expiresAt > fiveMinFromNow) {
      return cached.token;
    }
  }

  // Mint a new token
  const appJwt = createAppJwt();
  const res = await fetch(`${GITHUB_API}/app/installations/${installationId}/access_tokens`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${appJwt}`,
      Accept: ACCEPT,
      "X-GitHub-Api-Version": API_VERSION,
      "User-Agent": USER_AGENT,
    },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to get installation token (${res.status}): ${text}`);
  }

  const data = await res.json();
  const token = data.token as string;
  const expiresAt = new Date(data.expires_at as string);

  tokenCache.set(installationId, { token, expiresAt });
  tokenMintCount++;

  return token;
}

/** For testing — returns how many times a new token was minted (not cached). */
export function _getTokenMintCount(): number {
  return tokenMintCount;
}

/** For testing — reset the cache + counter. */
export function _resetTokenCache(): void {
  tokenCache.clear();
  tokenMintCount = 0;
}

// ---------------------------------------------------------------------------
// GitHub API helper — sends required headers + handles rate limiting
// ---------------------------------------------------------------------------

async function githubApi(
  path: string,
  installationId: string,
  opts: { method?: string; body?: string } = {},
): Promise<{ data: any; status: number; headers: Headers }> {
  const token = await getInstallationToken(installationId);
  const res = await fetch(`${GITHUB_API}${path}`, {
    method: opts.method || "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: ACCEPT,
      "X-GitHub-Api-Version": API_VERSION,
      "User-Agent": USER_AGENT,
      ...(opts.body ? { "Content-Type": "application/json" } : {}),
    },
    ...(opts.body ? { body: opts.body } : {}),
  });

  // Handle rate limiting
  if (res.status === 403) {
    const remaining = res.headers.get("x-ratelimit-remaining");
    if (remaining === "0") {
      const resetEpoch = parseInt(res.headers.get("x-ratelimit-reset") || "0", 10);
      const resetDate = new Date(resetEpoch * 1000);
      throw new Error(`GitHub rate limit exceeded. Resets at ${resetDate.toISOString()}`);
    }
  }

  const data = res.status === 204 ? null : await res.json().catch(() => null);
  return { data, status: res.status, headers: res.headers };
}

// ---------------------------------------------------------------------------
// Task 4 — Installation callback + storage
// ---------------------------------------------------------------------------

/**
 * Get the GitHub App install URL for the user to click.
 */
export function getInstallUrl(): string {
  const slug = process.env.GITHUB_APP_SLUG || "amolos";
  return `https://github.com/apps/${slug}/installations/new`;
}

/**
 * Fetch installation metadata from GitHub (via App JWT) and upsert a
 * GitHubAppInstallation row tied to the caller's org. Tenant-scoped.
 */
export async function fetchAndStoreInstallation(
  orgId: string,
  installationId: string,
): Promise<InstallationRecord> {
  // Fetch installation metadata via App JWT (not installation token)
  const appJwt = createAppJwt();
  const res = await fetch(`${GITHUB_API}/app/installations/${installationId}`, {
    headers: {
      Authorization: `Bearer ${appJwt}`,
      Accept: ACCEPT,
      "X-GitHub-Api-Version": API_VERSION,
      "User-Agent": USER_AGENT,
    },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to fetch installation ${installationId} (${res.status}): ${text}`);
  }

  const inst = await res.json();
  const accountLogin = inst.account?.login || "unknown";
  const accountType = (inst.account?.type === "User" ? "User" : "Organization") as AccountType;
  const accountAvatar = inst.account?.avatar_url || null;
  const permissions = inst.permissions || null;

  return createInstallation(orgId, installationId, accountLogin, accountType, accountAvatar, permissions);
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
// listInstallations — list installations for an org (tenant-scoped)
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
// Task 5 — Real repository discovery (paginated)
// ---------------------------------------------------------------------------

export async function discoverRepositories(
  installationId: string,
): Promise<{ repositories: DiscoveredRepository[]; sandbox: boolean }> {
  const installation = await db.gitHubAppInstallation.findUnique({
    where: { installationId },
  });
  if (!installation) {
    throw new Error(`Installation ${installationId} not found`);
  }

  // Sandbox path — when GitHub App is not configured
  if (!hasGitHubApp()) {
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

  // Real path — paginate GET /installation/repositories
  const repos: DiscoveredRepository[] = [];
  let page = 1;
  const perPage = 100;

  while (true) {
    const { data, status } = await githubApi(
      `/installation/repositories?per_page=${perPage}&page=${page}`,
      installationId,
    );

    if (status !== 200 || !data) {
      break;
    }

    const repoList = data.repositories || [];
    for (const r of repoList) {
      repos.push({
        githubId: String(r.id),
        fullName: r.full_name,
        owner: r.owner?.login || r.full_name.split("/")[0],
        name: r.name,
        private: r.private ?? false,
        defaultBranch: r.default_branch || "main",
        url: r.html_url || `https://github.com/${r.full_name}`,
        description: r.description || null,
        sandbox: false,
      });
    }

    if (repoList.length < perPage) break; // last page
    page++;
    if (page > 10) break; // safety cap (1000 repos)
  }

  return { sandbox: false, repositories: repos };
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
      webhookSecret,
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
// Task 6 — Real GitHub API data fetch (commits/PRs/contributors)
// Used by sync.ts when hasGitHubApp() is true and the repo is a real GitHub repo.
// ---------------------------------------------------------------------------

export interface GitHubCommit {
  sha: string;
  author: string;
  authorEmail: string;
  authoredAt: Date;
  message: string;
}

export interface GitHubPullRequest {
  number: number;
  title: string;
  state: string;
  author: string;
  body: string;
  mergedAt: Date | null;
  closedAt: Date | null;
  createdAt: Date;
}

export interface GitHubContributor {
  login: string;
  commits: number;
  avatarUrl: string | null;
}

/**
 * Fetch commits from GitHub API. Supports `since` for incremental sync.
 */
export async function fetchCommitsFromGitHub(
  installationId: string,
  owner: string,
  repo: string,
  since?: Date,
  maxPages = 5,
): Promise<GitHubCommit[]> {
  const commits: GitHubCommit[] = [];
  let page = 1;
  const perPage = 100;
  const sinceParam = since ? `&since=${since.toISOString()}` : "";

  while (page <= maxPages) {
    const { data, status } = await githubApi(
      `/repos/${owner}/${repo}/commits?per_page=${perPage}&page=${page}${sinceParam}`,
      installationId,
    );
    if (status !== 200 || !Array.isArray(data)) break;

    for (const c of data) {
      commits.push({
        sha: c.sha,
        author: c.commit?.author?.name || c.author?.login || "unknown",
        authorEmail: c.commit?.author?.email || "",
        authoredAt: new Date(c.commit?.author?.date || c.commit?.committer?.date || Date.now()),
        message: (c.commit?.message || "").split("\n")[0].slice(0, 500),
      });
    }

    if (data.length < perPage) break;
    page++;
  }

  return commits;
}

/**
 * Fetch pull requests from GitHub API (all states).
 */
export async function fetchPullRequestsFromGitHub(
  installationId: string,
  owner: string,
  repo: string,
  maxPages = 5,
): Promise<GitHubPullRequest[]> {
  const prs: GitHubPullRequest[] = [];
  let page = 1;
  const perPage = 100;

  while (page <= maxPages) {
    const { data, status } = await githubApi(
      `/repos/${owner}/${repo}/pulls?state=all&per_page=${perPage}&page=${page}&sort=created&direction=desc`,
      installationId,
    );
    if (status !== 200 || !Array.isArray(data)) break;

    for (const pr of data) {
      prs.push({
        number: pr.number,
        title: pr.title || `PR #${pr.number}`,
        state: pr.merged_at ? "merged" : pr.state,
        author: pr.user?.login || "unknown",
        body: (pr.body || "").slice(0, 5000),
        mergedAt: pr.merged_at ? new Date(pr.merged_at) : null,
        closedAt: pr.closed_at ? new Date(pr.closed_at) : null,
        createdAt: new Date(pr.created_at || Date.now()),
      });
    }

    if (data.length < perPage) break;
    page++;
  }

  return prs;
}

/**
 * Fetch contributors from GitHub API.
 */
export async function fetchContributorsFromGitHub(
  installationId: string,
  owner: string,
  repo: string,
  maxPages = 3,
): Promise<GitHubContributor[]> {
  const contributors: GitHubContributor[] = [];
  let page = 1;
  const perPage = 100;

  while (page <= maxPages) {
    const { data, status } = await githubApi(
      `/repos/${owner}/${repo}/contributors?per_page=${perPage}&page=${page}`,
      installationId,
    );
    if (status !== 200 || !Array.isArray(data)) break;

    for (const c of data) {
      contributors.push({
        login: c.login || "unknown",
        commits: c.contributions || 0,
        avatarUrl: c.avatar_url || null,
      });
    }

    if (data.length < perPage) break;
    page++;
  }

  return contributors;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "repo";
}

function detectLanguageFromName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("python") || lower.includes("django") || lower.includes("flask")) return "python";
  if (lower.includes("go-") || lower.startsWith("go")) return "go";
  if (lower.includes("rust")) return "rust";
  return "typescript";
}

function readLocalDefaultBranch(): string {
  try {
    const path = process.env.AMOLOS_LOCAL_REPO_PATH || "/home/z/my-project";
    const out = execSync(`git -C ${path} symbolic-ref --short HEAD`, {
      encoding: "utf8", timeout: 5000, stdio: ["pipe", "pipe", "pipe"],
    }).trim();
    return out || "main";
  } catch {
    return "main";
  }
}
