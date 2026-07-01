# Task 3-enterprise — Rewire enterprise module to real DB-backed APIs

**Agent:** full-stack-developer
**Task ID:** 3-enterprise
**Date:** 2025-07-01

## Context
- Read binding contracts: `worklog.md`, `AUDIT.md`, `DESIGN.md`, `types.ts`, pruned `data.ts` (only `AGENTS`, `SDK_FEATURES`, `THREAT_TYPE_LABEL`, `SEVERITY_META`, `COMPLIANCE_FRAMEWORKS` remain).
- Read existing `enterprise.tsx` — confirmed it imported the now-removed `TENANTS, TEAM, COMPLIANCE, AUDIT_LOGS` from `data.ts`, causing a hard compile error that took down the entire `page.tsx` SSR chain (and every API route through the dev server's `getCompilationErrors` path).
- Inspected real API routes: `/api/enterprise/tenants` (GET/POST), `/api/enterprise/team` (GET/POST), `/api/enterprise/audit` (GET, supports `?q=` and `?format=csv`), `/api/dashboard/metrics` (returns real `compliancePct` from enabled `SecurityRule` rows), `/api/sdk/config`.
- Inspected `repo.ts` to learn the exact shape of `User` rows returned by `getTeam()` (DB fields: `id, email, name?, role, tenantId?, mfa, status, lastActive?, createdAt`) and `Tenant` rows enriched by `getTenants()` route (adds `usedSeats, projects, score`).

## Work Log
- Rewrote `src/components/sentinelos/modules/enterprise.tsx` end-to-end (~960 lines):
  1. **Removed all mock imports** — no more `TENANTS, TEAM, COMPLIANCE, AUDIT_LOGS`. Only `COMPLIANCE_FRAMEWORKS` (legitimate reference data) is imported from `data.ts`.
  2. **Tenants tab:** `useEffect` → `fetch('/api/enterprise/tenants')` on mount. Real table renders `name`, plan Pill, `usedSeats/seats` with mini progress bar (`role="progressbar"` + aria-valuenow/min/max), `projects`, score (color-coded), region. **New tenant** button opens a Dialog with name + plan Select + region Select + seats Input; on submit `POST /api/enterprise/tenants` with proper validation (name required, seats 1-10000), toast on success/failure, and refetch via `fetchTenants()`. Honest empty state: "No tenants yet. Create your first tenant." with a create button. Loading + error states included.
  3. **Team & RBAC tab:** `useEffect` → `fetch('/api/enterprise/team')`. Real table renders avatar initials, name + email, role Pill, status dot+text, MFA icon, last-active relative time. **Invite member** button opens a Dialog with email + optional name + role Select; on submit `POST /api/enterprise/team` and refetch + toast. RBAC matrix kept as legitimate reference policy data (clearly labeled "policy"). Honest empty state for no members.
  4. **Audit Logs tab:** `useEffect` → `fetch('/api/enterprise/audit')`. Added real debounced (300ms) search input that calls `/api/enterprise/audit?q=<query>`. Real log rows: timestamp (mono), actor (agent/system/user styling), action → resource, IP, result Pill. **Export CSV** button: `window.open('/api/enterprise/audit?format=csv', '_blank')` — triggers a REAL CSV download from the server (Content-Type text/csv). Honest empty state: "No audit events yet. Security actions will be recorded here."
  5. **Compliance tab:** Uses `COMPLIANCE_FRAMEWORKS` from `data.ts` (real control definitions) + fetches `/api/dashboard/metrics` for the real `compliancePct` (computed server-side from enabled `SecurityRule` rows). Status bucketing: ≥90 compliant, 70-89 warning, <70 non-compliant — clearly labeled as "first approximation" since per-framework breakdowns aren't exposed yet. Each framework card shows ScoreGauge + control count + status Pill + next audit date. **Generate report** button: builds a REAL client-side JSON report (Blob) containing the framework's control list + computed status + evaluation basis, then triggers a download via `URL.createObjectURL` + `<a download>`. Honest, not a toast-only no-op.
  6. **SSO tab:** SSO providers kept as reference data (5 providers). All "Configure" buttons are honestly **DISABLED** with a `Tooltip` "SSO integration available on Enterprise plan — contact sales" (wrapped in a focusable `<span tabIndex={0}>` so the tooltip works on the disabled button — Radix disabled buttons don't fire events). No more fake "Configure"/"Connect" toasts. The policy switches (Enforce SSO, SCIM, session lifetime) are local-only state, explicitly labeled with a "demo" Pill, and the Apply button fires an honest `toast("Policy preview updated (demo)", { description: "This preview does not persist until SSO is enabled on your tenant." })` — never claims a real save. The Posture card shows honest "0% / — / off" values (no fake 100%/83%). The "View access policy" button (which had no `onClick` in the original) is now honestly **disabled**.

## Key decisions
- **Defensive shape-mapping for DB rows:** wrote `mapUserToMember(u: DbUser): TeamMember` to coerce the DB's string `role`/`status` fields into the typed union (with safe fallback to `viewer`/`active`), and `fmtRelative` for `lastActive`. This protects the UI from DB rows that violate the type union without throwing.
- **`usedSeats`/`score` can be 0 from the API** — handled gracefully (shows `—` instead of misleading "0" for score; clamps `pct` to `[0,100]` to avoid divide-by-zero on `seats=0`).
- **Debounced server-side search** (300ms) for audit logs instead of client-side filtering — the search hits the real DB `OR` query in `getAuditLogs()`. The result-select filter (`all/success/denied/error`) stays client-side since it's a small post-filter on already-fetched rows.
- **CSV export via `window.open`** — the server route already returns a real `text/csv` response with `content-disposition: attachment`. No client-side CSV serialization needed; the browser handles the download natively.
- **Compliance "first approximation" honesty:** the metrics API returns a single overall `compliancePct`. I bucket each framework from that single number and **label it explicitly** in the chart subtitle ("Status is derived from the overall compliance percentage returned by `/api/dashboard/metrics`, which is computed server-side from enabled `SecurityRule` rows"). The JSON report artifact documents the evaluation basis in its `summary.evaluationBasis` field so downstream auditors know exactly what the number means.
- **Disabled-button tooltip pattern:** Radix `Tooltip` doesn't fire on native `<button disabled>` (pointer events are suppressed). Wrapped the disabled Button in a `<span tabIndex={0}>` with an `aria-label` so the tooltip is reachable by keyboard and the constraint is communicated accessibly.

## Verification
- `bun run lint` → **exit 0, zero errors** across the project (and `npx eslint src/components/sentinelos/modules/enterprise.tsx` → exit 0 in isolation).
- `npx tsc --noEmit` → **zero errors in `enterprise.tsx`**. (Pre-existing errors remain in `repo.ts`, `engine/*`, `threat-intel.tsx` — all owned by other tasks/agents.)
- File line count: 960 LOC.

## Stage Summary
- **Files modified:** `src/components/sentinelos/modules/enterprise.tsx` (full rewrite, 796 → 960 LOC).
- **No other files touched.** (Did not modify `data.ts`, `repo.ts`, API routes, or other modules — all within scope and contract.)
- **Honesty wins:**
  - Every tenant row traces to a real `Tenant` DB row (with real `usedSeats`/`projects` counts from `User`/`Project` tables).
  - Every team row traces to a real `User` DB row.
  - Every audit log row traces to a real `AuditLog` DB row.
  - Compliance status traces to the real `compliancePct` computed from `SecurityRule` rows.
  - Every button either does something real (POST + refetch / Blob download / window.open CSV) OR is honestly disabled (SSO Configure) OR is clearly labeled as a local-only demo preview (policy switches).
  - Honest empty states everywhere — no fake "Acme/Globex/Initech" tenants, no fake "Dana Scully / Fox Mulder" team members, no fake audit log entries.
- **Known blocker (NOT this task's):** the dev server is currently unable to render `/` end-to-end because `src/components/sentinelos/modules/threat-intel.tsx:19` still imports `GEO_NODES, makeThreat, seedThreats` from `data.ts` — those exports were removed when the threat-intel mock data was pruned. That module's migration is owned by the threat-intel agent (task 3-c / 3-threats). Once that module is rewired to `/api/threats/live` + `/api/threats/map` (which already exist and return real DB data), the dev server will compile cleanly and the Enterprise module will render in the preview. My enterprise.tsx itself compiles cleanly (verified via isolated lint + tsc).

