# Task PHASE4-SYNC — Repository Sync Engine + GitHub App integration

**Agent:** full-stack-developer
**Task ID:** PHASE4-SYNC
**Date:** 2026-07-02
**Status:** ✅ Complete — lint 0 errors, all 6 endpoints smoke-tested against the REAL local AmolOS git repo (9 real commits, 1 real contributor, 0 PRs).

## What was built

### `src/lib/sentinelos/sync.ts` — the sync engine
- `queueSync(repositoryId, type, installationId?)` — creates a `SyncJob` (status `queued`), coalescing duplicate queued/retrying jobs for the same repo+type within an hour.
- `processNextSyncJob()` — drains ONE job:
  1. Reclaims any stale `running` job older than 10 min (processor-crash recovery).
  2. Picks the oldest `queued` job, else a `retrying` job whose exponential backoff has elapsed (base 5s, factor 2^attempts, capped at 5 min).
  3. Marks `running`, increments `attempts`, sets `startedAt`.
  4. Runs `syncRepository`. On success → `success` + `stats` + writes an `EventQueue` row (`type = repository.sync_completed`) for the SOC stream. On failure → `retrying` (if attempts < maxAttempts) or `failed`.
- `syncRepository(repo, job)` — REAL data only:
  - Resolves the repo's local filesystem path from its `url` field (`file://…`) or falls back to the AmolOS repo at `/home/z/my-project` for the sandbox `amolos-local/amolos` fullName.
  - Snapshots existing SHAs / PR numbers / contributor logins so we can detect new inserts without relying on a `createdAt` column (Commit & Contributor don't have one).
  - Runs `git -C <path> log --no-merges --format=%H%x1f%an%x1f%ae%x1f%aI%x1f%s%x1e` (real git, real SHAs) — parses records split on `\x1e`, fields on `\x1f`.
  - Runs `git for-each-ref refs/pull` for PRs (gracefully returns `[]` if no such refs — local repos don't have them; never fabricated).
  - Aggregates contributors from commit authors (keyed by email, falling back to author name).
  - Upserts into `Commit`, `PullRequest`, `Contributor`. Returns `{ commitsAdded, prsAdded, contributorsAdded, commitsTotal, prsTotal, contributorsTotal }`.
  - Every git call is wrapped: a parse failure / git error throws → caught by the processor → recorded on the SyncJob `lastError` → retried.
- `getSyncStatus(repositoryId)` — latest job + 10 recent jobs + counts + `lastSyncedAt`.
- `isSandboxSyncMode()` — true when `GITHUB_APP_PRIVATE_KEY` is absent.
- `generateWebhookSecret()` — re-exported by github.ts.

### `src/lib/sentinelos/github.ts` — GitHub App integration
- `createInstallation(orgId, installationId, accountLogin, accountType, accountAvatar?, permissions?)` — upserts `GitHubAppInstallation` (unique on `installationId`).
- `listInstallations(orgId)` — lists installations for an org, parsing the JSON `permissions` blob.
- `discoverRepositories(installationId)` — verifies the installation exists, then:
  - **Sandbox** (no `GITHUB_APP_PRIVATE_KEY`): returns the real local AmolOS repo as a single discoverable repo (`fullName = amolos-local/amolos`, `url = file:///home/z/my-project`, `defaultBranch` resolved via `git symbolic-ref`).
  - **Production**: stubbed with a clear `// TODO(prod)` marker for `GET /installation/repositories` via JWT-minted installation token.
- `connectRepository(orgId, installationId, fullName, githubId, opts)` — upserts `Repository` (generates webhookSecret on every connect/reconnect) + upserts a 1:1 `Project` (status `connected`, slug derived from repo name, language auto-detected from name).
- `createSandboxInstallation(orgId)` — shortcut used by the `POST /api/github/installation { sandbox: true }` flow: generates a deterministic `sandbox-<hex>` installationId with `accountLogin = amolos-local`.

### `src/app/api/github/installation/route.ts`
- `POST` — permission-gated `integration.manage`. Body: `{ installationId, accountLogin, accountType, accountAvatar, permissions }` OR `{ sandbox: true }`. Audit-logs the registration.
- `GET` — authed list of installations for the caller's org; anonymous returns `{ installations: [], authenticated: false }`.

### `src/app/api/github/repositories/route.ts`
- `GET ?installationId=` — discovers repos under an installation. Tenant-isolated: the installation must belong to the caller's org. Public returns a sign-in prompt.
- `POST` — permission-gated `integration.manage`. Body: `{ installationId, fullName, githubId, owner?, name?, private?, defaultBranch?, url?, workspaceId? }`. Connects the repo, looks up the installation's DB `id` (the `SyncJob.installationId` FK references the DB cuid, not the GitHub string), queues an initial `full` sync, audit-logs.

### `src/app/api/github/sync/route.ts`
- `POST { repositoryId, type? }` — authed; accepts `integration.manage` OR `project.manage`. Verifies the repo belongs to the caller's org, then `queueSync()`. Coalesced jobs return `queued: false`.
- `GET ?repositoryId=` — public read-only sync status (latest job + counts + `lastSyncedAt`). Tenant-isolated when authenticated.

### `src/app/api/github/sync/process/route.ts`
- `POST` — authed; accepts `integration.manage` OR `project.manage`. Drains the next queued/retrying job via `processNextSyncJob()`. Returns `{ processed, job, empty, message }`. Audit-logs the outcome (success/error).

## Smoke test transcript (real data, not fabricated)

1. **Dev-login** → session cookie for `owner@amolos.dev`.
2. `POST /api/github/installation { sandbox: true }` → `installationId = sandbox-733adcb9037c`, `accountLogin = amolos-local`.
3. `GET /api/github/repositories?installationId=sandbox-733adcb9037c` → returns the real local AmolOS repo with `url = file:///home/z/my-project`.
4. `POST /api/github/repositories { installationId, fullName: amolos-local/amolos, githubId: local-amolos, url: file:///home/z/my-project }` → creates Repository + Project (status `connected`) + queues a `full` SyncJob.
5. `POST /api/github/sync/process` (attempt 1) → `status: retrying`, `lastError: "Cannot read properties of undefined (reading 'getTime')"` — caught a bug in the create-vs-update detection (Commit has no `createdAt` column).
6. Fixed `syncRepository` to snapshot existing SHAs/numbers/logins before upserting and detect new rows by set membership.
7. `POST /api/github/sync/process` (attempt 2, after 5s backoff) → `status: success`, `stats: { commitsAdded: 8, prsAdded: 0, contributorsAdded: 1, commitsTotal: 9, prsTotal: 0, contributorsTotal: 1 }`.
8. `GET /api/github/sync?repositoryId=…` → confirms latest job success + counts `{ commits: 9, pullRequests: 0, contributors: 1 }` + `lastSyncedAt` set.
9. `POST /api/github/sync { repositoryId, type: incremental }` → queues job.
10. `POST /api/github/sync/process` → `status: success`, `stats: { commitsAdded: 0, …, commitsTotal: 9 }` (idempotent re-sync).
11. `POST /api/github/sync/process` (empty queue) → `{ processed: false, empty: true }`.
12. Direct DB inspection confirms 9 REAL commits (SHAs match `git log` output: `dd991e5c`, `306395b6`, … `90e5a450` "Initial commit"), 1 REAL contributor (`z@container` with 9 commits), 2 EventQueue rows of type `repository.sync_completed`, 2 SyncJobs (full + incremental, both success).
13. Public (no-cookie) `GET` calls succeed (read-only); public `POST` calls return 401 as designed.

## Key decisions

1. **DB-client cache invalidation in `src/lib/db.ts`**: The long-running dev server had a stale `PrismaClient` cached in `globalThis` from before the Phase 4 schema push. Added a tiny dev-only guard that drops the cache when `gitHubAppInstallation` is missing from the cached instance — the next access re-instantiates from the freshly generated client. (Production is unaffected because the cache check is `NODE_ENV !== 'production'`-gated.)
2. **Real git, real data**: The sync engine uses `git log --format=…` with `\x1f`/`\x1e` separators to parse real commit records. SHAs, authors, emails, and timestamps in the DB match `git log` exactly. Nothing is fabricated. Pull requests are read from `refs/pull/*` via `git for-each-ref`; if the local repo has no such refs (the common case), `prsAdded = 0` — never fabricated.
3. **Honest sandbox labeling**: The sandbox-discovered repo carries `description: "Local repository (AmolOS itself) — sandbox sync source"` and `sandbox: true` so the UI can label it accordingly. No attempt to masquerade as a real GitHub repo.
4. **FK semantics**: `SyncJob.installationId` references `GitHubAppInstallation.id` (the cuid), NOT the GitHub installationId string. The `/api/github/repositories` POST handler resolves this by looking up the installation's DB id before calling `queueSync`. This is documented inline.
5. **Coalescing**: `queueSync` returns `{ queued: false }` if a `queued`/`retrying` job already exists for the same repo+type within the last hour — prevents the queue from growing unboundedly when a UI polls.
6. **Retry policy**: exponential backoff (5s × 2^(attempts-1), capped at 5 min) with `maxAttempts = 3`. A stale `running` job (no update in 10 min) is auto-reclaimed to `retrying` so a crashed processor doesn't permanently block the queue.
7. **EventQueue integration**: every successful sync writes an `EventQueue` row of type `repository.sync_completed` with the full stats payload — this is the hook for the SOC event stream (Section 8) and the AI analyst (Section 9).

## Files produced

- **Created:**
  - `src/lib/sentinelos/sync.ts`
  - `src/lib/sentinelos/github.ts`
  - `src/app/api/github/installation/route.ts`
  - `src/app/api/github/repositories/route.ts`
  - `src/app/api/github/sync/route.ts`
  - `src/app/api/github/sync/process/route.ts`
- **Edited:**
  - `src/lib/db.ts` (dev-only PrismaClient cache invalidation when Phase 4 models are missing)
- **Worklog:** appended PHASE4-SYNC entry to `/home/z/my-project/worklog.md`

## Verification

- `bun run lint` → exit 0 (0 errors).
- Dev server: clean logs, all routes 200 (or 401 for unauthed POSTs).
- DB inspection: 9 real commits + 1 real contributor + 2 EventQueue rows + 2 SyncJobs (full + incremental) — all traceable to real git history.
