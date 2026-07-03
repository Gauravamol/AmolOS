// AmolOS Phase 4 — Repository Sync Engine
//
// Real data only. In the sandbox (no GITHUB_APP_PRIVATE_KEY) the engine syncs
// against the real local AmolOS git repository at /home/z/my-project using the
// `git` CLI. In production, with real GitHub App credentials, this module
// would call the GitHub REST/GraphQL API instead — but the queue/retry/stats
// contract is identical.
//
// Public surface:
//   queueSync(repositoryId, type, installationId?) — enqueue a SyncJob row
//   processNextSyncJob()                            — drain one queued/retrying job
//   syncRepository(repo, job)                       — actually perform the sync
//   getSyncStatus(repositoryId)                     — latest job + counts
//
// Retry policy: exponential backoff, base 5s, factor 2^attempts, capped at 5min.
// A failed job becomes "retrying" until attempts ≥ maxAttempts, then "failed".

import { db } from "@/lib/db";
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  hasGitHubApp,
  fetchCommitsFromGitHub,
  fetchPullRequestsFromGitHub,
  fetchContributorsFromGitHub,
} from "./github";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SyncJobType = "full" | "incremental";
export type SyncJobStatus = "queued" | "running" | "success" | "failed" | "retrying";

export interface SyncStats {
  commitsAdded: number;
  prsAdded: number;
  contributorsAdded: number;
  commitsTotal: number;
  prsTotal: number;
  contributorsTotal: number;
}

export interface SyncStatus {
  repositoryId: string;
  latestJob: SyncJobSummary | null;
  recentJobs: SyncJobSummary[];
  counts: { commits: number; pullRequests: number; contributors: number };
  lastSyncedAt: Date | null;
}

export interface SyncJobSummary {
  id: string;
  type: SyncJobType;
  status: SyncJobStatus;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  stats: SyncStats | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  createdAt: Date;
}

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

/** Where the real local AmolOS repository lives. Used by sandbox sync. */
const LOCAL_REPO_PATH = process.env.AMOLOS_LOCAL_REPO_PATH || "/home/z/my-project";

/** Exponential backoff base (seconds). */
const BACKOFF_BASE_SECONDS = 5;
const BACKOFF_CAP_SECONDS = 5 * 60;

/** Consider a "running" job stale after this many minutes (crashed processor). */
const STALE_RUNNING_MINUTES = 10;

/** Max commits to ingest per sync (newest first). */
const MAX_COMMITS_PER_SYNC = 500;

/**
 * Sandbox detection — when the GitHub App private key is absent we sync the
 * real local repo via `git`. When present, production code paths take over
 * (those code paths live in github.ts; this module only needs the path).
 */
export function isSandboxSyncMode(): boolean {
  return !hasGitHubApp();
}

// ---------------------------------------------------------------------------
// queueSync — enqueue a SyncJob
// ---------------------------------------------------------------------------

export async function queueSync(
  repositoryId: string,
  type: SyncJobType = "incremental",
  installationId?: string,
): Promise<{ job: SyncJobSummary; queued: boolean }> {
  // Coalesce: if there's already a queued/retrying job for this repo+type
  // within the last hour, don't stack duplicates — return the existing one.
  const existing = await db.syncJob.findFirst({
    where: {
      repositoryId,
      type,
      status: { in: ["queued", "retrying"] },
      createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) },
    },
    orderBy: { createdAt: "desc" },
  });
  if (existing) {
    return { job: toSummary(existing), queued: false };
  }

  const job = await db.syncJob.create({
    data: {
      repositoryId,
      installationId: installationId || null,
      type,
      status: "queued",
      attempts: 0,
      maxAttempts: 3,
    },
  });
  return { job: toSummary(job), queued: true };
}

// ---------------------------------------------------------------------------
// processNextSyncJob — drain one queued/retrying job
// ---------------------------------------------------------------------------

export async function processNextSyncJob(): Promise<{
  processed: boolean;
  job: SyncJobSummary | null;
  empty: boolean;
}> {
  // 1. Reclaim any stale "running" job (processor crashed mid-sync).
  const staleCutoff = new Date(Date.now() - STALE_RUNNING_MINUTES * 60 * 1000);
  const stale = await db.syncJob.findFirst({
    where: { status: "running", startedAt: { lt: staleCutoff } },
    orderBy: { startedAt: "asc" },
  });
  if (stale) {
    await db.syncJob.update({
      where: { id: stale.id },
      data: {
        status: "retrying",
        lastError: `Stale running job reclaimed after ${STALE_RUNNING_MINUTES}m`,
        finishedAt: new Date(),
      },
    });
  }

  // 2. Pick the next job: oldest "queued", or a "retrying" job whose backoff elapsed.
  const now = new Date();
  const retryingCutoff = new Date(now.getTime() - BACKOFF_CAP_SECONDS * 1000);

  // Find queued jobs first.
  let job = await db.syncJob.findFirst({
    where: { status: "queued" },
    orderBy: { createdAt: "asc" },
  });

  // If none queued, look for retrying jobs that have waited their backoff.
  if (!job) {
    const candidates = await db.syncJob.findMany({
      where: { status: "retrying" },
      orderBy: { createdAt: "asc" },
      take: 20,
    });
    for (const c of candidates) {
      const waitedMs = now.getTime() - (c.finishedAt?.getTime() ?? c.createdAt.getTime());
      const requiredMs = backoffMs(c.attempts);
      if (waitedMs >= requiredMs) {
        job = c;
        break;
      }
    }
    // unused variable guard
    void retryingCutoff;
  }

  if (!job) {
    return { processed: false, job: null, empty: true };
  }

  // 3. Mark as running.
  const updated = await db.syncJob.update({
    where: { id: job.id },
    data: {
      status: "running",
      attempts: job.attempts + 1,
      startedAt: now,
      finishedAt: null,
      lastError: null,
    },
  });

  // 4. Load the repository and run the sync.
  const repo = await db.repository.findUnique({
    where: { id: job.repositoryId },
  });
  if (!repo) {
    const failed = await db.syncJob.update({
      where: { id: updated.id },
      data: {
        status: "failed",
        lastError: "Repository row not found",
        finishedAt: new Date(),
      },
    });
    return { processed: true, job: toSummary(failed), empty: false };
  }

  try {
    const stats = await syncRepository(repo, updated);
    const finished = await db.syncJob.update({
      where: { id: updated.id },
      data: {
        status: "success",
        stats: JSON.stringify(stats),
        lastError: null,
        finishedAt: new Date(),
      },
    });
    await db.repository.update({
      where: { id: repo.id },
      data: { lastSyncedAt: new Date() },
    });

    // Enqueue an event for the SOC stream (Section 8).
    await db.eventQueue.create({
      data: {
        type: "repository.sync_completed",
        payload: JSON.stringify({
          repositoryId: repo.id,
          jobId: finished.id,
          fullName: repo.fullName,
          stats,
          syncedAt: new Date().toISOString(),
        }),
        status: "queued",
      },
    });

    return { processed: true, job: toSummary(finished), empty: false };
  } catch (e: any) {
    const errorMessage = String(e?.message || e);
    const attempts = updated.attempts;
    const exhausted = attempts >= updated.maxAttempts;
    const failed = await db.syncJob.update({
      where: { id: updated.id },
      data: {
        status: exhausted ? "failed" : "retrying",
        lastError: errorMessage,
        finishedAt: new Date(),
      },
    });
    return { processed: true, job: toSummary(failed), empty: false };
  }
}

// ---------------------------------------------------------------------------
// syncRepository — the actual sync logic
// ---------------------------------------------------------------------------

export async function syncRepository(
  repo: {
    id: string;
    fullName: string;
    url: string | null;
    defaultBranch: string;
  },
  job: { id: string; type: string; attempts: number },
): Promise<SyncStats> {
  // Branch: real GitHub API vs sandbox git CLI
  if (hasGitHubApp() && repo.url && repo.url.startsWith("https://github.com/")) {
    return syncRepositoryFromGitHub(repo, job);
  }

  // Sandbox path — local git CLI (unchanged, real data)
  return syncRepositoryFromLocal(repo);
}

// ---------------------------------------------------------------------------
// Real GitHub API sync — fetches commits/PRs/contributors via the GitHub App
// ---------------------------------------------------------------------------

async function syncRepositoryFromGitHub(
  repo: { id: string; fullName: string; url: string | null; defaultBranch: string },
  job: { id: string; type: string; attempts: number },
): Promise<SyncStats> {
  // Find the installation for this repo's org
  const dbRepo = await db.repository.findUnique({ where: { id: repo.id } });
  if (!dbRepo) throw new Error(`Repository ${repo.id} not found`);

  // Find installation via the org
  const installation = await db.gitHubAppInstallation.findFirst({
    where: { organizationId: dbRepo.organizationId },
  });
  if (!installation) {
    throw new Error(`No GitHub App installation found for org ${dbRepo.organizationId}`);
  }

  const [owner, name] = repo.fullName.split("/");
  const installationId = installation.installationId;

  // For incremental sync, use the last synced commit date as `since`
  let since: Date | undefined;
  if (job.type === "incremental") {
    const lastCommit = await db.commit.findFirst({
      where: { repositoryId: repo.id },
      orderBy: { authoredAt: "desc" },
    });
    if (lastCommit) since = lastCommit.authoredAt;
  }

  // Snapshot existing natural keys for dedup
  const [existingCommitShas, existingPrNumbers, existingContributorLogins] = await Promise.all([
    db.commit.findMany({ where: { repositoryId: repo.id }, select: { sha: true } }).then((r) => new Set(r.map((x) => x.sha))),
    db.pullRequest.findMany({ where: { repositoryId: repo.id }, select: { number: true } }).then((r) => new Set(r.map((x) => x.number))),
    db.contributor.findMany({ where: { repositoryId: repo.id }, select: { login: true } }).then((r) => new Set(r.map((x) => x.login))),
  ]);

  // 1. Commits
  const ghCommits = await fetchCommitsFromGitHub(installationId, owner, name, since, MAX_COMMITS_PER_SYNC / 100);
  let commitsAdded = 0;
  for (const c of ghCommits) {
    if (existingCommitShas.has(c.sha)) continue; // dedup — skip existing
    await db.commit.create({
      data: {
        repositoryId: repo.id, sha: c.sha, message: c.message,
        author: c.author, authorEmail: c.authorEmail, authoredAt: c.authoredAt,
      },
    });
    commitsAdded++;
  }

  // 2. Pull requests
  const ghPrs = await fetchPullRequestsFromGitHub(installationId, owner, name, 5);
  let prsAdded = 0;
  for (const pr of ghPrs) {
    if (existingPrNumbers.has(pr.number)) continue; // dedup
    await db.pullRequest.create({
      data: {
        repositoryId: repo.id, number: pr.number, title: pr.title,
        state: pr.state, author: pr.author, body: pr.body,
        mergedAt: pr.mergedAt, closedAt: pr.closedAt, createdAt: pr.createdAt,
      },
    });
    prsAdded++;
  }

  // 3. Contributors
  const ghContributors = await fetchContributorsFromGitHub(installationId, owner, name, 3);
  let contributorsAdded = 0;
  for (const c of ghContributors) {
    if (existingContributorLogins.has(c.login)) {
      // Update commit count
      await db.contributor.update({
        where: { repositoryId_login: { repositoryId: repo.id, login: c.login } },
        data: { commits: c.commits, avatarUrl: c.avatarUrl },
      });
    } else {
      await db.contributor.create({
        data: { repositoryId: repo.id, login: c.login, commits: c.commits, avatarUrl: c.avatarUrl },
      });
      contributorsAdded++;
    }
  }

  // 4. Totals
  const [commitsTotal, prsTotal, contributorsTotal] = await Promise.all([
    db.commit.count({ where: { repositoryId: repo.id } }),
    db.pullRequest.count({ where: { repositoryId: repo.id } }),
    db.contributor.count({ where: { repositoryId: repo.id } }),
  ]);

  return { commitsAdded, prsAdded, contributorsAdded, commitsTotal, prsTotal, contributorsTotal };
}

// ---------------------------------------------------------------------------
// Sandbox local git sync (unchanged — real git data, no GitHub API)
// ---------------------------------------------------------------------------

async function syncRepositoryFromLocal(
  repo: { id: string; fullName: string; url: string | null; defaultBranch: string },
): Promise<SyncStats> {
  const repoPath = resolveLocalRepoPath(repo);
  if (!repoPath) {
    throw new Error(
      `No local path resolvable for repository ${repo.fullName} (url=${repo.url || "null"}). ` +
        `In sandbox mode the repo URL must start with file:// — or fall back to the AmolOS repo itself.`,
    );
  }

  // Snapshot existing natural keys for dedup
  const [existingCommitShas, existingPrNumbers, existingContributorLogins] = await Promise.all([
    db.commit.findMany({ where: { repositoryId: repo.id }, select: { sha: true } }).then((rows) => new Set(rows.map((r) => r.sha))),
    db.pullRequest.findMany({ where: { repositoryId: repo.id }, select: { number: true } }).then((rows) => new Set(rows.map((r) => r.number))),
    db.contributor.findMany({ where: { repositoryId: repo.id }, select: { login: true } }).then((rows) => new Set(rows.map((r) => r.login))),
  ]);

  // 1. Commits
  const commits = readCommitsFromGit(repoPath, MAX_COMMITS_PER_SYNC);
  let commitsAdded = 0;
  for (const c of commits) {
    const isNew = !existingCommitShas.has(c.sha);
    await db.commit.upsert({
      where: { repositoryId_sha: { repositoryId: repo.id, sha: c.sha } },
      update: { message: c.message, author: c.author, authorEmail: c.authorEmail, authoredAt: c.authoredAt },
      create: { repositoryId: repo.id, sha: c.sha, message: c.message, author: c.author, authorEmail: c.authorEmail, authoredAt: c.authoredAt },
    });
    if (isNew) commitsAdded++;
  }

  // 2. PRs
  const prs = readPullRequestsFromGit(repoPath);
  let prsAdded = 0;
  for (const pr of prs) {
    const isNew = !existingPrNumbers.has(pr.number);
    await db.pullRequest.upsert({
      where: { repositoryId_number: { repositoryId: repo.id, number: pr.number } },
      update: { title: pr.title, state: pr.state, author: pr.author, body: pr.body, mergedAt: pr.mergedAt, closedAt: pr.closedAt },
      create: { repositoryId: repo.id, number: pr.number, title: pr.title, state: pr.state, author: pr.author, body: pr.body, mergedAt: pr.mergedAt, closedAt: pr.closedAt, createdAt: pr.createdAt },
    });
    if (isNew) prsAdded++;
  }

  // 3. Contributors
  const contributorMap = new Map<string, { commits: number; email: string }>();
  for (const c of commits) {
    const key = c.authorEmail || c.author;
    const existing = contributorMap.get(key);
    if (existing) existing.commits++;
    else contributorMap.set(key, { commits: 1, email: c.authorEmail });
  }
  let contributorsAdded = 0;
  for (const [login, info] of contributorMap) {
    const isNew = !existingContributorLogins.has(login);
    await db.contributor.upsert({
      where: { repositoryId_login: { repositoryId: repo.id, login } },
      update: { commits: info.commits },
      create: { repositoryId: repo.id, login, commits: info.commits },
    });
    if (isNew) contributorsAdded++;
  }

  // 4. Totals
  const [commitsTotal, prsTotal, contributorsTotal] = await Promise.all([
    db.commit.count({ where: { repositoryId: repo.id } }),
    db.pullRequest.count({ where: { repositoryId: repo.id } }),
    db.contributor.count({ where: { repositoryId: repo.id } }),
  ]);

  return { commitsAdded, prsAdded, contributorsAdded, commitsTotal, prsTotal, contributorsTotal };
}

// ---------------------------------------------------------------------------
// getSyncStatus — latest job + counts for a repo
// ---------------------------------------------------------------------------

export async function getSyncStatus(repositoryId: string): Promise<SyncStatus> {
  const [latestJob, recentJobs, repo, counts] = await Promise.all([
    db.syncJob.findFirst({
      where: { repositoryId },
      orderBy: { createdAt: "desc" },
    }),
    db.syncJob.findMany({
      where: { repositoryId },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    db.repository.findUnique({
      where: { id: repositoryId },
      select: { lastSyncedAt: true },
    }),
    Promise.all([
      db.commit.count({ where: { repositoryId } }),
      db.pullRequest.count({ where: { repositoryId } }),
      db.contributor.count({ where: { repositoryId } }),
    ]).then(([commits, pullRequests, contributors]) => ({
      commits,
      pullRequests,
      contributors,
    })),
  ]);

  return {
    repositoryId,
    latestJob: latestJob ? toSummary(latestJob) : null,
    recentJobs: recentJobs.map(toSummary),
    counts,
    lastSyncedAt: repo?.lastSyncedAt ?? null,
  };
}

// ---------------------------------------------------------------------------
// Internal helpers — git parsing
// ---------------------------------------------------------------------------

interface ParsedCommit {
  sha: string;
  author: string;
  authorEmail: string;
  authoredAt: Date;
  message: string;
}

interface ParsedPullRequest {
  number: number;
  title: string;
  state: string;
  author: string;
  body: string;
  mergedAt: Date | null;
  closedAt: Date | null;
  createdAt: Date;
}

/**
 * Resolve the local filesystem path for a repository.
 * - Sandbox default: if url starts with file://, use that.
 * - Sandbox fallback: the AmolOS repo itself at LOCAL_REPO_PATH.
 * - Production: returns null (GitHub API path is handled in github.ts).
 */
function resolveLocalRepoPath(repo: { url: string | null; fullName: string }): string | null {
  if (repo.url?.startsWith("file://")) {
    return repo.url.slice("file://".length);
  }
  // Sandbox fallback — only for the AmolOS repo itself.
  if (isSandboxSyncMode() && (repo.fullName === "amolos-local/amolos" || repo.fullName === "local/amolos")) {
    return LOCAL_REPO_PATH;
  }
  return null;
}

/**
 * Run `git log` and parse real commits. Field separator \x1f, record separator \x1e.
 * Never fabricates — if git fails, the error bubbles up to be recorded on the SyncJob.
 */
function readCommitsFromGit(repoPath: string, limit: number): ParsedCommit[] {
  const format = ["%H", "%an", "%ae", "%aI", "%s"].join("%x1f");
  // %x1e between records, trailing newline after each record.
  const out = execSync(
    `git -C ${shellQuote(repoPath)} log --no-merges --no-color -n ${limit} --format=${shellQuote(format + "%x1e")}`,
    { encoding: "utf8", timeout: 30_000, maxBuffer: 20 * 1024 * 1024 },
  );

  const records = out.split("\x1e").map((r) => r.trim()).filter(Boolean);
  const commits: ParsedCommit[] = [];
  for (const rec of records) {
    const [sha, author, authorEmail, authoredIso, subject] = rec.split("\x1f");
    if (!sha) continue;
    const authoredAt = new Date(authoredIso);
    if (isNaN(authoredAt.getTime())) continue;
    commits.push({
      sha: sha.trim(),
      author: (author || "unknown").trim(),
      authorEmail: (authorEmail || "").trim(),
      authoredAt,
      message: (subject || "").trim(),
    });
  }
  return commits;
}

/**
 * Pull `refs/pull/*` from the local repo. Most local clones don't have these
 * refs — that's fine, we return an empty list. No fabrication.
 */
function readPullRequestsFromGit(repoPath: string): ParsedPullRequest[] {
  try {
    const format = ["%(refname:short)", "%(objectname:short)", "%(creatordate:iso-strict)"].join("%x1f");
    const out = execSync(
      `git -C ${shellQuote(repoPath)} for-each-ref --format=${shellQuote(format + "%x1e")} refs/pull refs/refs/pull`,
      { encoding: "utf8", timeout: 15_000, stdio: ["pipe", "pipe", "pipe"] },
    );
    const records = out.split("\x1e").map((r) => r.trim()).filter(Boolean);
    const prs: ParsedPullRequest[] = [];
    for (const rec of records) {
      // refname like "pull/5/head" → number 5
      const [refname, _sha, creatorIso] = rec.split("\x1f");
      const match = refname?.match(/pull\/(\d+)\/(head|merge)/i);
      if (!match) continue;
      const number = parseInt(match[1], 10);
      if (!number) continue;
      const createdAt = creatorIso ? new Date(creatorIso) : new Date();
      if (isNaN(createdAt.getTime())) continue;
      prs.push({
        number,
        title: `Local PR #${number}`,
        state: "open",
        author: "local-contributor",
        body: "",
        mergedAt: null,
        closedAt: null,
        createdAt,
      });
    }
    return prs;
  } catch {
    // No refs/pull in the local repo — that's expected. Return empty.
    return [];
  }
}

function backoffMs(attempts: number): number {
  const seconds = Math.min(BACKOFF_BASE_SECONDS * Math.pow(2, Math.max(0, attempts - 1)), BACKOFF_CAP_SECONDS);
  return seconds * 1000;
}

function shellQuote(s: string): string {
  // POSIX-safe single-quote escape.
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

function toSummary(row: {
  id: string;
  type: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  stats: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  createdAt: Date;
}): SyncJobSummary {
  let stats: SyncStats | null = null;
  if (row.stats) {
    try {
      stats = JSON.parse(row.stats) as SyncStats;
    } catch {
      stats = null;
    }
  }
  return {
    id: row.id,
    type: row.type as SyncJobType,
    status: row.status as SyncJobStatus,
    attempts: row.attempts,
    maxAttempts: row.maxAttempts,
    lastError: row.lastError,
    stats,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    createdAt: row.createdAt,
  };
}

// ---------------------------------------------------------------------------
// Webhook secret generator (used by github.ts via re-export)
// ---------------------------------------------------------------------------

export function generateWebhookSecret(): string {
  return randomBytes(32).toString("hex");
}
