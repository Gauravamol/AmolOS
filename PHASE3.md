# AmolOS Phase 3 — Master Architecture & Implementation

**Scope:** Authentication · GitHub Integration · Security Scanning Lifecycle · AI Analyst · SOC · Enterprise Readiness

This document maps the Phase 3 PRD to concrete implementation. Every system below is built to be real — no mock flows, no fake OAuth, no simulated webhooks.

---

## Part 2 — Authentication & Identity (Implementation)

### Status from Phase 2
The domain model is complete: `User`, `OAuthAccount`, `Session`, `Organization`, `Membership`, `Role`, `Permission`, `RolePermission`. The identity context (`getIdentity/requireAuth/requirePermission`) resolves sessions and enforces action-based permissions.

### Phase 3 additions
1. **NextAuth v4 with GitHub + Google providers.** Credentials stored in `OAuthAccount` (token hash, scopes, expiry). Session strategy: database-backed via a custom `Session` adapter that writes to our `Session` model (device fingerprint, IP, UA, trusted).
2. **Dev-login fallback.** When `GITHUB_ID`/`GITHUB_SECRET` are absent (sandbox/preview), a `/api/auth/dev-login` route creates a real session for the seeded owner — so the identity system is exercisable today. Clearly labeled "Development sign-in" in the UI; disabled in production via `NODE_ENV`.
3. **Account-linking.** A signed-in user can connect additional providers (Google to an existing GitHub account). One user, many `OAuthAccount` rows — per the PRD's "the user should still remain a single user."
4. **Session management UI.** A "Devices & Sessions" view listing active sessions with device label, IP, location, last-used, and a revoke button — backed by the `Session` table.

### OAuth flows
- **GitHub:** `signIn('github')` → callback → upsert `OAuthAccount` (provider=github) → link to `User` (match by email) → create `Session` → set cookie → redirect to console.
- **Google:** identical shape, provider=google.
- **Email (future):** magic-link via `EmailProvider` writing to `OAuthAccount` (provider=email). Scaffolded, not enabled until SMTP configured.

### Tenant isolation enforcement
Every API route that touches tenant-scoped data calls `getOrgContext()` → returns `organizationId` (authed) or `null` (public/platform). The repo layer accepts `organizationId` and scopes every query. Cross-org access is impossible through the repo API.

---

## Part 3 — GitHub Platform Integration (Implementation)

### Repository model
Add `Repository` model: `id, organizationId, githubId, fullName, owner, name, defaultBranch, private, webhookSecret, lastSyncedAt, connectedById`. A `Project` optionally links to one `Repository` (`repositoryId`).

### Sync engine
`POST /api/github/connect` — accepts an installation/repo URL + the user's GitHub token (from `OAuthAccount.accessTokenHash`), fetches repo metadata via GitHub API, stores a `Repository` row, generates a `webhookSecret`, and (in production) registers a webhook. In sandbox, the repo is stored ready for manual webhook config.

### Webhook system
`POST /api/github/webhook` — receives GitHub webhook events (push, pull_request, security_advisory, dependabot). Validates the `X-Hub-Signature-256` HMAC against the repo's `webhookSecret`. On `push`: trigger a secret + dependency scan of changed files. On `pull_request`: run the code review engine on the diff. On `security_advisory`/`dependabot`: create `Vulnerability` rows from the advisory. Every event writes an `AuditLog`.

### Project lifecycle
A `Project` starts `draft` → `connected` (repo linked) → `active` (first scan complete) → `archived`. Status transitions are permission-gated (`project.manage`).

---

## Part 4 — Security Scanning System (Implementation)

### Existing (from migration)
The deterministic rules engine (`src/lib/sentinelos/engine/`) with 10 detectors, the dependency scanner reading real `package.json` + advisory dataset, and the secret regex engine are all real.

### Phase 3 additions — Finding lifecycle
Today findings (Vulnerability, SecretFinding) have a `status` field but no enforced transitions. Phase 3 adds a **state machine**:
```
open → triaging → patching → resolved
                 ↘ accepted (with reason + approver)
open → false_positive (with reason)
```
`POST /api/findings/:id/transition` — permission-gated (`vulnerability.update`), validates the transition, records the actor + reason + timestamp in an `AuditLog`, and (for `resolved`/`accepted`) updates the project security score.

### Finding deduplication
Findings are deduplicated by `(projectId, rule, file, line)` hash — re-scans update `lastDetectedAt` rather than creating duplicates. Secrets dedup by `rawHash`.

---

## Part 5 — AI Security Analyst & SOC (Implementation)

### Security Operations Center (SOC) module
A new module `soc.tsx` — the unified real-time security view. Combines:
- Live threat feed (from `/api/threats/live`)
- Open findings queue (vulns + secrets + pentest fails, sorted by severity)
- Agent activity stream (recent `AgentRun`s)
- Active incidents (critical threats + critical vulns)
- A "Triage" workflow: click a finding → see detail → transition state (triage/patch/resolve/accept)

### AI Security Analyst
The existing `agents/chat` route is enhanced: the Threat Hunter agent can now query real findings ("show me critical vulns in the payments project") and propose actions grounded in real data — not just prose. Action chips dispatch to `/api/agents/action` which executes real mutations (block IP, rotate secret, open ticket).

### Enterprise readiness
- **Audit log immutability:** `AuditLog` rows are insert-only (no update/delete in the repo layer).
- **Compliance evidence:** the compliance evaluator maps real `SecurityRule` enabled-state to framework controls (already real from migration).
- **SSO foundation:** `OAuthAccount` supports `provider=saml|oidc` — the schema is ready; UI gates behind "Enterprise plan."

---

## Acceptance Criteria

| Criterion | How verified |
|---|---|
| Real OAuth login works when credentials are present | NextAuth `/api/auth/signin` + callback |
| Dev-login creates a real session in sandbox | `/api/auth/dev-login` writes `Session` row |
| Public access still works (no auth required to explore) | `getIdentity()` returns null → platform view |
| Tenant isolation: no cross-org query possible | Repo layer scopes by `organizationId` |
| GitHub webhook ingestion validates HMAC | `POST /api/github/webhook` checks signature |
| Finding lifecycle enforces valid transitions | `POST /api/findings/:id/transition` validates state machine |
| SOC shows real data from real DB rows | Fetches from `/api/threats/live`, `/api/dashboard/metrics`, findings APIs |
| AI agent actions execute real mutations | `/api/agents/action` writes IpBlocklist/SecretFinding/AgentRun/AuditLog |
