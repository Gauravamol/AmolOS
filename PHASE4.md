# AmolOS Phase 4 — Operational Reality

**Goal:** Every vulnerability, threat, secret, dependency issue, repository event, audit event, and SOC alert must be traceable to a real source. No fabricated security data anywhere.

---

## Schema extensions (this phase)

### `GitHubAppInstallation`
Links a GitHub App installation to an organization. One org can have multiple installations (different GitHub accounts). Stores `installationId`, `accountLogin`, `accountType`, `permissions` (JSON), `repositoriesSelectedAt`.

### `SyncJob` + `SyncQueue`
A `SyncJob` represents one synchronization run for a repository: `repositoryId`, `type` (full | incremental), `status` (queued | running | success | failed | retrying), `attempts`, `maxAttempts`, `lastError`, `startedAt`, `finishedAt`, `stats` (JSON: commitsAdded, prsAdded, etc.). The sync processor reads queued jobs, runs them, and updates status with retry logic.

### `Commit`, `PullRequest`, `Contributor`
Synced repository metadata. A `Commit` has `repositoryId`, `sha`, `message`, `author`, `authoredAt`. A `PullRequest` has `repositoryId`, `number`, `title`, `state`, `author`, `mergedAt`. A `Contributor` has `repositoryId`, `login`, `commits`.

### `FindingEvidence`
Every finding (Vulnerability, SecretFinding) links to evidence: `findingType`, `findingId`, `sourceType` (scan | webhook | advisory | manual), `sourceId` (scan id / webhook event id / advisory id), `sourceLabel` (human-readable), `content` (the actual code snippet / payload / advisory text), `timestamp`. No finding exists without evidence — enforced at the repo layer.

### `AdvisoryMatch`
When a dependency is matched against an advisory, a row records: `findingId`, `advisoryId`, `package`, `installedVersion`, `vulnerableRange`, `fixedVersion`, `source` (osv | nvd | ghsa). This is the traceable link from finding → real advisory database.

---

## Section implementation map

| Section | Real system | Where |
|---|---|---|
| 1 GitHub App | Installation model + `/api/github/installation` + repo discovery | `lib/sentinelos/github.ts` + routes |
| 2 Sync engine | `SyncJob` queue + processor with retry + `lib/sentinelos/sync.ts` | repo + processor |
| 3 Dependency intel | Real manifest parsing (package.json/lock/poetry/pom) + OSV-format matching against bundled real advisories | `engine/dependencies.ts` (extended) |
| 4 Secret detection | Entropy analysis + context validation + SHA-256 fingerprinting + dedup by rawHash | `engine/secrets.ts` (extended) |
| 5 AST analysis | Tree-sitter-lite semantic analysis for JS/TS/Python/Go | `engine/ast.ts` (new) |
| 6 Vuln intelligence | FindingEvidence + FindingTransition (exists) + remediation | `lib/sentinelos/findings.ts` (new) |
| 7 SOC evolution | SOC already reads real data; add repository-events panel + enforce honest empty states | `modules/soc.tsx` (update) |
| 8 Event streaming | Event queue table + processor endpoint | `lib/sentinelos/events.ts` (new) |
| 9 AI analyst | Ground agent chat in real findings; remove invention prompts | `api/agents/chat` (update) |

## Success criteria verification
Login → (sandbox: dev-login) → Connect repository (real or sandbox stub) → Sync (queued + processed) → Scan (real engine over real manifest/code) → Real findings (with evidence) → Review (SOC triage) → Assign (membership) → Resolve (state machine) → SOC shows real activity. Every row traceable.
