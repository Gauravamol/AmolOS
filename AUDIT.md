# SentinelOS — Architecture Audit & Migration Roadmap

**Audit date:** 2025-07-01
**Auditor:** SentinelOS Engineering
**Scope:** Full codebase audit to transition from a visual prototype to a production-grade application security platform.

---

## Executive Summary

SentinelOS is currently a **high-fidelity visual prototype**, not a security platform. The design system, Three.js background, glassmorphism UI, and 8 module screens are production-quality front-end engineering. But beneath the surface, **approximately 95% of the data the user sees is fabricated**:

- **0 of 10 API routes** read from or write to the database.
- **0 of 8 modules** that have a backing API actually call it (4 modules have APIs they ignore; 4 have no API at all).
- **The Prisma schema (8 models) is pushed to SQLite but every table is empty** — no application code has ever inserted a row.
- **There is no authentication.** NextAuth.js is installed but unused; the "Dana Scully / Owner · acme.io" user in the topbar is a hardcoded string.
- **There is no runtime protection.** No `middleware.ts` exists. The "Security SDK" the product sells is not enforced anywhere — not even on itself.
- **The "live" threat feed, attack map, security score, active-threats counter, and blocked-today counter are all client-side `Math.random()` generators** driven by `setInterval`.
- **Only 3 routes call the LLM** (`agents/chat`, `security/review`, `pentest/run`), and all three have hardcoded fabricated fallbacks that return plausible-looking output when the model is unavailable — so even the "AI" is partially faked.

This document is the honest accounting and the plan to fix it.

---

## 1. Current Architecture

### 1.1 Stack
| Layer | Technology | Status |
|---|---|---|
| Framework | Next.js 16 (App Router, Turbopack) | ✅ real, working |
| Language | TypeScript 5 (strict) | ✅ real |
| Styling | Tailwind CSS 4 + custom cyberpunk design system | ✅ real |
| UI primitives | shadcn/ui (New York) + Radix | ✅ real |
| Animation | Framer Motion | ✅ real |
| 3D background | three.js (raw, no R3F) | ✅ real, pointer-reactive |
| Charts | Recharts | ✅ real |
| State (client) | Zustand (`useSentinel`) | ✅ real |
| State (server) | TanStack Query | ⚠️ installed, **unused** |
| Forms | React Hook Form + Zod | ⚠️ installed, **unused** |
| ORM | Prisma 6 + SQLite | ⚠️ schema pushed, **client never called** |
| Auth | NextAuth.js v4 | ❌ installed, **completely unused** |
| AI | z-ai-web-dev-sdk (LLM) | ⚠️ used in 3 routes, with fabricated fallbacks |
| Real-time | socket.io | ❌ not implemented (an examples/websocket demo exists but is disconnected) |

### 1.2 Folder structure
```
src/
├── app/
│   ├── api/                    # 10 route files — see §3
│   ├── layout.tsx              # fonts + Toaster + forced dark
│   ├── page.tsx                # client component: landing OR app-shell switch
│   └── globals.css             # cyberpunk design system (real, good)
├── components/
│   ├── sentinelos/             # product layer (12 files)
│   │   ├── app-shell.tsx       # sidebar + topbar + ticker + footer
│   │   ├── boot-sequence.tsx   # cosmetic boot overlay
│   │   ├── command-palette.tsx # ⌘K nav (real)
│   │   ├── landing-hero.tsx    # marketing hero
│   │   ├── shared.tsx          # GlassCard, StatTile, ScoreGauge, badges
│   │   ├── three-background.tsx# particle network
│   │   └── modules/            # 8 module screens — see §4
│   └── ui/                     # 46 shadcn primitives
├── lib/
│   ├── db.ts                   # Prisma singleton (real, never called)
│   ├── utils.ts                # cn() helper
│   └── sentinelos/
│       ├── data.ts             # ~85% fabricated — see §5
│       ├── store.ts            # Zustand (fabricated defaults)
│       ├── types.ts            # shared TS types (real, good)
│       ├── sdk-config.ts       # deterministic SDK config generator (real)
│       └── DESIGN.md           # design contract (real, good)
├── hooks/
│   ├── use-mobile.ts           # shadcn media query hook
│   └── use-toast.ts            # shadcn toast hook
└── (no middleware.ts)          # ❌ MISSING — no runtime protection

prisma/
└── schema.prisma               # 9 models, pushed, EMPTY
```

### 1.3 Authentication flow
**There is none.** NextAuth.js v4 is in `package.json` but:
- No `src/app/api/auth/[...nextauth]/route.ts`
- No `src/lib/auth.ts` / `authOptions`
- No `getServerSession` / `useSession` call anywhere in `src/`
- No session provider in `layout.tsx`
- The topbar avatar ("Dana Scully / Owner · acme.io") is a hardcoded JSX string

The `User` and `Tenant` Prisma models exist but are unused. RBAC roles ("owner/admin/analyst/developer/viewer") are display-only strings in a hardcoded `TEAM` array.

### 1.4 State management
- **Client nav state:** Zustand `useSentinel` — `activeModule`, `booted`, `sidebarOpen`, `paletteOpen`, `activeAgent`. This is real and well-used.
- **Client "metrics":** Zustand holds `securityScore: 87`, `activeThreats: 12`, `blockedToday: 184320` as **fabricated initial values**, mutated by client-side `setInterval` random-walks in the dashboard and threat-intel modules (not by server data).
- **Server state:** TanStack Query is installed but never used. Modules either import hardcoded arrays or call `fetch()` directly into local `useState`.

### 1.5 Real-time
No WebSocket / SSE / socket.io implementation in the product. An `examples/websocket` folder exists (a disconnected demo). The "live" threat feed is `setInterval(() => setFeed(f => [makeThreat(), ...f]))` — polling a random generator, not a stream.

---

## 2. Database Models Audit

`prisma/schema.prisma` defines 9 models. All pushed to SQLite. **All empty. None queried by any code.**

| Model | Purpose | Used? | Real data? |
|---|---|---|---|
| `Project` | Secured applications | ❌ never queried | empty |
| `Scan` | Scan runs (review/pentest/secret/dep) | ❌ never queried | empty |
| `Vulnerability` | Detected vulns | ❌ never queried | empty — UI shows hardcoded `VULNERABILITIES[]` |
| `ThreatEvent` | Runtime attacks | ❌ never queried | empty — UI shows `makeThreat()` random output |
| `SecretFinding` | Detected secrets | ❌ never queried | empty — UI shows hardcoded `SEEDED_FINDINGS[]` |
| `AgentRun` | Agent action log | ❌ never queried | empty |
| `AuditLog` | Enterprise audit trail | ❌ never queried | empty — UI shows hardcoded `AUDIT_LOGS[]` |
| `Tenant` | Multi-tenancy | ❌ never queried | empty — UI shows hardcoded `TENANTS[]` |
| `User` | Users + RBAC | ❌ never queried | empty — UI shows hardcoded `TEAM[]` |

**Schema quality:** The model design is reasonable but has gaps for a real security platform: no `IpBlocklist`, no `SecurityRule`, no `SdkEvent` (ingested SDK reports), no `ApiKey` (for SDK auth), no `Webhook` (for SIEM forwarding), no relations between `User`→`Tenant`, no `role` enum normalization.

---

## 3. API Routes Audit

10 route files. **0 touch the DB. 3 call the LLM. 5 are pure mock.**

| Route | Method | DB? | LLM? | Reality |
|---|---|---|---|---|
| `api/route.ts` | GET | ❌ | ❌ | **Placeholder** — returns `{ message: "Hello, world!" }`. Dead code. |
| `api/dashboard/metrics` | GET | ❌ | ❌ | **Mock** — hardcoded literals: `securityScore:87`, `activeThreats:12`, `blockedToday:184320`; `riskTrend` is a fixed 7-element array re-stamped with today's date. |
| `api/threats/live` | GET | ❌ | ❌ | **Mock** — 12 fresh `makeThreat()` random threats; `blockedRate` artificially floored to ≥96.5 "to feel live even on a bad sample"; `sourceCountries` floored upward. |
| `api/threats/map` | GET | ❌ | ❌ | **Mock** — hardcoded `GEO_NODES` + `Math.random()` arcs. |
| `api/agents/status` | GET | ❌ | ❌ | **Mock** — hardcoded `AGENTS` with ±2..+3 `Math.random()` jitter on every poll. |
| `api/agents/chat` | POST | ❌ | ✅ | **Real LLM, fabricated fallback** — persona prompts are real; on ANY SDK failure returns 1 of 3 canned in-character strings per agent. Never persists the conversation or the agent's actions. |
| `api/security/review` | POST | ❌ | ✅ | **Real LLM, heuristic fallback** — `simulateReview()` regex heuristics are actually decent (SQLi concat, innerHTML, eval, AKIA/ghp_/sk- secrets). But findings are never persisted to `Scan`/`Vulnerability`. |
| `api/pentest/run` | POST | ❌ | ✅ | **Real LLM, hardcoded fallback** — `FALLBACK_REPORT` is a pre-written 87%-coverage/3-critical/6-remediation report. **No target is ever probed** — the "pentest" is a string substitution. |
| `api/secrets/scan` | POST | ❌ | ❌ | **Fabricated** — has real regex `RULES` but never scans a real repo. Synthesizes a fake "corpus" from a hash of the URL via an LCG PRNG; assigns findings to a hardcoded `FAUX_FILES` list of 14 invented paths. |
| `api/sdk/config` | GET | ❌ | ❌ | **Real (deterministic generator)** — renders a config string from `SDK_FEATURES`. The only honest route; it does what it claims. |

---

## 4. Frontend Modules Audit

| Module | Fetches its API? | Fabricated live data? | Real actions? |
|---|---|---|---|
| `dashboard-overview` | ❌ ignores `/api/dashboard/metrics` | ✅ `activeThreats` random-walk (4.5s), risk-trend random-walk (9s) | "Run full scan" = 2.6s spinner, no scan |
| `security-sdk` | n/a (no API needed) | ❌ | Copy buttons real (clipboard); toggles are local-only, never persisted |
| `ai-reviewer` | ✅ `/api/security/review` | loading-step animation only (benign) | Analyze real; Apply-fix = toast+local state (no patch); Generate-PR = fake PR# via `Math.random` |
| `threat-intel` | ❌ ignores `/api/threats/live` + `/api/threats/map` | ✅ `makeThreat()` feed (2s), arc spawner (1.5s), `blockedToday` random-walk (1.2s), `AttackAnalytics` random data, IP "lookup" = deterministic hash | Block/watchlist/incident = toast-only |
| `pentest` | ✅ `/api/pentest/run` (report only) | per-vector timing faked with `Math.random`; **outcomes read from hardcoded `PENTEST_VECTORS`, not scanned** | Export-PDF / Create-tickets = toast-only; Re-run = sets target only |
| `secret-detection` | ✅ `/api/secrets/scan` | 2s enforced shimmer delay | Revoke = flips local flag (no rotation); policy toggles = local-only, no enforcement |
| `security-agents` | ✅ `/api/agents/chat` | none | Action chips (block-ip/patch/quarantine/etc.) = toast-only "queued, awaiting human approval"; Autopilot switch = cosmetic |
| `enterprise` | ❌ no API calls at all | none | New-tenant / invite / export-CSV / generate-report / SSO / session-policy = **all toast-only**; one button ("View access policy") has no `onClick` at all |

### Fabricated "live" telemetry the user mistakes for real
1. Dashboard `activeThreats` random-walk → propagates to global store → topbar red badge (`dashboard-overview.tsx:372–380`).
2. Dashboard risk-trend chart random-walk (`dashboard-overview.tsx:388–411`).
3. Threat-intel live feed via `makeThreat()` (`threat-intel.tsx:636–649`).
4. Threat-intel map arc spawner (`threat-intel.tsx:381–409`).
5. Threat-intel `blockedToday` counter random-walk → store (`threat-intel.tsx:1177–1182`).
6. Threat-intel IP "lookup" = deterministic hash masquerading as reputation intel (`threat-intel.tsx:235–273`).
7. App-shell `ThreatTicker` cycles 10 hardcoded strings every 12s (`app-shell.tsx:222–241`).
8. `/api/agents/status` jitters hardcoded numbers on every poll.

---

## 5. Mock Data Sources Catalogue

`src/lib/sentinelos/data.ts` — **~85% fabricated.** Of ~15 exports:

| Export | Classification |
|---|---|
| `AGENTS` (5) | ❌ Fabricated personas + fake stats |
| `SDK_FEATURES` (12) | ✅ Legitimate static reference data |
| `VULNERABILITIES` (10) | ❌ Hardcoded fake CVEs |
| `DEPENDENCIES` (8) | ❌ Hardcoded fake dep/vuln counts |
| `COMPLIANCE` (5) | ❌ Hardcoded fake control counts |
| `TENANTS` (5) | ❌ Fictional companies (Acme/Globex/Initech…) |
| `TEAM` (6) | ❌ X-Files character names |
| `AUDIT_LOGS` (10) | ❌ Hardcoded actions, IP computed from loop index |
| `GEO_NODES` (10) | ❌ Hardcoded fake attack counts per city |
| `PENTEST_VECTORS` (8) | ❌ Pre-decided pass/fail outcomes |
| `THREAT_TYPE_LABEL` | ✅ Legitimate enum→label map |
| `SEVERITY_META` | ✅ Legitimate enum→meta map |
| `makeThreat()` | ❌ `Math.random()` threat generator |
| `seedThreats(n)` | ❌ `Math.random()` batch generator |

**Other mock sources outside `data.ts`:**
- `store.ts` initial metrics (`securityScore:87`, `activeThreats:12`, `blockedToday:184320`)
- `app-shell.tsx` `ThreatTicker` samples (10 strings)
- `ai-reviewer.tsx` `SAMPLE_SNIPPET`, `RECENT_SCANS`
- `threat-intel.tsx` `generateIpIntel()` deterministic hash, `AttackTimeline` events
- `pentest.tsx` `PAST_RUNS`
- `secret-detection.tsx` `SEEDED_FINDINGS` (10), `INTEGRATIONS`
- `security-agents.tsx` `SUGGESTED_PROMPTS`, `RECENT_ACTIONS`, `AGENT_GREETINGS`
- `enterprise.tsx` RBAC matrix, SSO providers
- `landing-hero.tsx` stat tiles ("184M+", "99.99%", "<50ms", "12")

---

## 6. Simulated / Placeholder Services

| Claimed capability | Reality |
|---|---|
| "Security SDK" enforcing CSP/HSTS/CSRF/XSS/SQLi/rate-limit/bot | **Not enforced anywhere.** No `middleware.ts`. The config generator is real but the enforcement doesn't exist. |
| "AI Penetration Testing" simulating attacks on a target | **No target is ever probed.** Returns LLM prose or a hardcoded report. |
| "Secret Detection" scanning repositories | **No repo is ever read.** Synthesizes findings from a URL hash. |
| "Threat Intelligence" live monitoring | **No real traffic is monitored.** `makeThreat()` fabricates events. |
| "5 AI Security Agents" autonomously defending | **Agents only chat.** Their "actions" (block IP, patch, quarantine) are toast-only. No agent loop, no scheduling, no execution. |
| "Dependency Monitor" watching the graph | **Static hardcoded `DEPENDENCIES[]`.** Never reads `package.json`. |
| "Compliance Auditor" mapping controls | **Hardcoded `COMPLIANCE[]` counts.** No real control evaluation. |
| "Multi-tenancy / RBAC / SSO / Audit logs" | **All display-only.** No tenant isolation, no role enforcement, no SSO provider, audit log is a hardcoded array. |
| "184M+ threats blocked / day" (landing) | **Marketing fiction.** |

---

## 7. Unused Components / Dependencies / Technical Debt

**Unused installed packages:** `@tanstack/react-query`, `react-hook-form`, `@hookform/resolvers`, `zod`, `next-auth`, `react-syntax-highlighter`, `@mdxeditor/editor`, `next-intl`, `@dnd-kit/*`, `embla-carousel-react`, `react-resizable-panels`, `react-day-picker`, `input-otp`.

**Dead code:**
- `src/app/api/route.ts` — "Hello world" placeholder.
- `examples/websocket` — disconnected demo, not part of the app.
- The entire `skills/` folder — unrelated to the product.

**Tech debt:**
- `data.ts` is a 270-line fabrication file masquerading as a data layer.
- `store.ts` ships fabricated metric defaults that the UI renders as real before any fetch.
- 4 modules have backing APIs they never call (dashboard, threat-intel) or that return fabrications (threats/live, secrets/scan).
- The `import { db } from "@/lib/db"` inside `ai-reviewer.tsx:55` is inside a code-sample **string literal** — misleading to future readers and linters.
- No env validation. `.env` is a single `DATABASE_URL` line.
- No error boundary. A single runtime error in a module crashes the whole console.

---

## 8. Migration Roadmap

The goal: **every screen, metric, button, chart, notification, threat, finding, score, recommendation, and action must be backed by real logic and real data.** No random generators. No hardcoded security findings. No fabricated AI outputs.

The migration is ordered by **leverage** (what unblocks the most reality downstream) and **honesty** (what's most misleading today).

### Phase 2 — Real Foundation (the spine)

**2.1 Database & persistence layer**
- Extend `prisma/schema.prisma`: add `IpBlocklist`, `SdkEvent` (ingested SDK reports), `SecurityRule`, `ApiKey` (SDK auth), `Webhook`, `DependencyCache`, `Advisory`. Add `User.tenantId` relation, normalize `role` to enum, add `Tenant`↔`Project` relations.
- Run `db:push`. Write `prisma/seed.ts` to seed **only legitimate reference data** (agent persona metadata, compliance framework definitions, SDK feature catalog) — never fake findings/threats/metrics.
- Create `src/lib/sentinelos/repo.ts` — typed repository functions over Prisma (`getThreats`, `logThreat`, `getVulns`, `createScan`, `logAudit`, etc.). All routes import from here; no route calls Prisma directly.

**2.2 Real runtime protection — SentinelOS protects itself**
- Create `src/middleware.ts` implementing the actual Security SDK rules against **incoming requests to SentinelOS itself**: SQLi/XSS/path-traversal pattern detection on query params + body, rate limiting (in-memory token bucket per IP), bot heuristics (missing/known-bad UA), security headers (CSP/HSTS/X-Frame/etc.).
- Every blocked/detected request writes a real `ThreatEvent` row to the DB via the repo.
- This is the keystone: it makes the threat feed, the map, the dashboard counters, and the audit log **real by construction** — they reflect actual attacks against the platform.

**2.3 Real security rules engine (deterministic, no AI)**
- Create `src/lib/sentinelos/engine/` — a real static-analysis + detection library:
  - `sqli.ts`, `xss.ts`, `ssrf.ts`, `csrf.ts`, `rce.ts`, `path-traversal.ts`, `secrets.ts`, `crypto.ts`, `headers.ts` — each exports `detect(input): Finding[]` using real regex/AST-lite rules.
  - `request-rules.ts` — the same rules adapted for runtime request inspection (used by middleware).
  - `dependency-rules.ts` — reads `package.json` + a bundled advisory dataset (JSON) and returns real `Dependency[]` with real vuln counts.
- This engine is **the single source of truth**. The AI reviewer uses it as its deterministic baseline; the LLM becomes an *enhancement layer* (explains + suggests fixes), not the detector.

**2.4 SDK ingestion API**
- `POST /api/sdk/report` — authenticated via API key, accepts `{ type, sourceIp, target, payload, blocked }` from a real `sentinelos` SDK installed in a protected app. Validates, writes `ThreatEvent`, updates aggregates.
- `POST /api/sdk/event` — generic event ingestion.
- Document the contract in `DESIGN.md`.

### Phase 3 — Real Modules (wire each screen to real data)

**3.1 Threat Intelligence (highest honesty impact)**
- Replace `makeThreat()`/`seedThreats()` with `GET /api/threats/live` → `db.threatEvent.findMany({ orderBy: { timestamp: 'desc' }, take: 50 })`.
- Replace the client-side `setInterval` feed with **Server-Sent Events** (`GET /api/threats/stream`) OR 5s polling of `/api/threats/live`.
- Map arcs come from real `ThreatEvent` geolocation (derive lat/lng from real source IP via a local GeoIP lookup or the MaxMind GeoLite CSV bundled in `lib/`).
- `blockedToday` = `db.threatEvent.count({ where: { blocked: true, timestamp: { gte: startOfDay } } })` — real, computed.
- IP intel: real `/api/threats/ip-intel?ip=` that queries `db.threatEvent` for that IP's actual history + a real GeoIP/ASN lookup. No deterministic hash.
- `ThreatTicker` subscribes to the same real stream.

**3.2 Security Dashboard**
- `GET /api/dashboard/metrics` → real `db` aggregates: `vulnCount = db.vulnerability.count()`, `activeThreats = db.threatEvent.count({ where: { blocked: false } })`, `blockedToday = …`, compliance from real control evaluation, risk-trend from real hourly buckets.
- `securityScore` = **real computed score** from a documented formula (weighted sum of: open-vuln severity, block rate, dependency health, compliance pass-rate, SDK coverage). Not a literal.
- Remove both client-side random-walk intervals. Poll `/api/dashboard/metrics` every 15s.
- Wire the module to actually call its API (it currently ignores it).

**3.3 AI Security Reviewer**
- `POST /api/security/review` → run the **real rules engine** first (deterministic findings), then optionally call the LLM to enrich explanations/autofixes. The engine findings are always returned; LLM output is merged as `explanation`/`autofix` fields. **Remove the fabricated `simulateReview` fallback** — the engine IS the fallback.
- Persist the scan: `db.scan.create({ type: 'review', findings: engineResults.length, reportJson })` + `db.vulnerability.createMany(...)` for each finding.
- "Apply auto-fix" → show the real diff from the engine's autofix (deterministic). "Generate Pull Request" → either implement a real GitHub PR endpoint or **remove the button** until real. (Roadmap: remove for now; add when GitHub OAuth exists.)

**3.4 Secret Detection**
- `POST /api/secrets/scan` → accept **pasted code or an uploaded file**, run the real `secrets.ts` engine rules over the actual content. **Remove the URL-hash corpus synthesis entirely.** If a repo URL is given and there's no git access, return an honest "repository access not configured" error, not fake findings.
- Persist findings to `db.secretFinding`.
- "Revoke" → write an `AuditLog` row (`action: 'rotate-secret'`) + mark `rotated: true` in DB. Not a real cloud rotation yet, but a real persisted state change (honest).

**3.5 AI Penetration Testing**
- Replace the seeded `PENTEST_VECTORS` outcomes with a **real self-scan**: the pentest engine sends the actual attack payloads (from a real payload library) against SentinelOS's own API routes (which are now really protected by middleware) and records the **actual** pass/block/fail result. This is real — the platform attacks itself.
- `POST /api/pentest/run` returns the real vector results + an LLM-generated executive summary (LLM as prose layer only, over real data).
- Persist `db.scan.create({ type: 'pentest' })`.

**3.6 AI Security Agents**
- Keep the LLM chat (it's real). **Make the action chips real:** "Block IP" → `db.ipBlocklist.create()` + middleware reads blocklist; "Apply patch" → opens a real draft (persisted); "Quarantine" → flips a real host-status field; "Rotate secret" → real `db.secretFinding` update + audit log. Each action writes an `AuditLog` and an `AgentRun`.
- Agent stats (`tasksToday`, `threatsMitigated`) = real `db.agentRun.count({ where: { agentId, createdAt: { gte: startOfDay } } })`.

**3.7 Enterprise**
- `GET /api/enterprise/tenants` → `db.tenant.findMany()`. "New tenant" → `db.tenant.create()`.
- `GET /api/enterprise/team` → `db.user.findMany()`. "Invite" → `db.user.create({ status: 'invited' })`.
- `GET /api/enterprise/audit` → `db.auditLog.findMany()` with real search/filter. "Export CSV" → generate a real CSV file response.
- Compliance = real control evaluation against the actual middleware/rules/SDK config (e.g., "CSP enabled?" → check middleware config → control pass/fail).
- SSO: implement real NextAuth with one provider (GitHub) as proof, or honestly mark as "coming soon" with a disabled state (not a fake "Configure" button).

**3.8 Security SDK module**
- The config generator is already real. Make toggles **persist** to `db.securityRule` (or a `SdkConfig` JSON blob) so they drive the actual middleware behavior. A toggle change = a real config change = real enforcement change.

### Phase 4 — Real Auth & Multi-tenancy
- Implement NextAuth (credentials + GitHub OAuth). `src/lib/auth.ts`, `[...nextauth]/route.ts`, `SessionProvider` in layout.
- Middleware enforces: unauthenticated → only `/` (landing) + `/api/auth`; authenticated → console.
- Every query scoped by `session.user.tenantId`. RBAC enforced per route.
- Real audit logging on every authenticated mutation.

### Phase 5 — Real-time & Integrations
- SSE or socket.io mini-service for live threat stream (the only legitimate use of real-time — pushing real new `ThreatEvent` rows to connected consoles).
- Real GitHub App for: secret scanning of actual repos, PR creation from the patch agent, dependency PRs.
- Webhook out to SIEM (Splunk/elastic) on real incidents.

### Phase 6 — QA & Hardening
- Lint, tsc, Agent Browser end-to-end verification that **every** number on screen traces to a real DB row or real computation.
- Remove every `Math.random()` that isn't UI-only (boot jitter, copy-button reset).
- Add an error boundary per module.
- Load testing on the middleware (it now runs on every request).

---

## 9. Honest Empty States

A real platform with no incoming traffic has an empty threat feed. That is **correct and honest**, not a bug. The UI must show:
- "No threats detected yet. The SDK is active — attacks against your endpoints will appear here in real time."
- "No vulnerabilities found. Run a scan to analyze your code."
- "No secrets detected in the last scan."

This is the single biggest mindset shift: **an empty real state is worth more than a full fake one.**

---

## 10. Success Criteria

The migration is complete when, for every metric on every screen, an engineer can answer "where does this number come from?" with a specific DB query or computation — never "it's hardcoded" or "it's random."
