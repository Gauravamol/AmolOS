# Task PHASE3-SOC — Build Security Operations Center module + register in nav

**Agent:** full-stack-developer
**Date:** 2026-07-02
**Status:** ✅ Complete — lint 0 errors, dev server clean, all 5 endpoints smoke-tested returning real data.

## What was done

### 1. New API: `src/app/api/findings/list/route.ts` (GET)
Returns real **open** findings from the DB to drive the SOC triage queue:
- Vulnerabilities where `status ∈ {open, triaging, patching, accepted}` (i.e. not resolved/false_positive).
- Secret findings where `rotated = false`.
- Sorted by severity (critical first) then recency; capped at 40.
- Each item carries `findingType: "vulnerability" | "secret"` so the client can call back to `POST /api/findings` with the correct type.

### 2. New module: `src/components/sentinelos/modules/soc.tsx`
Named export `SecurityOperationsCenter`. Single-screen analyst command center.

**Layout (everything visible, no tabs):**
- SectionHeader — kicker "Security Operations", title "Security Operations Center", description per spec, Live SOC pill + Refresh action.
- Top row (4 StatTiles): Critical Threats (red/sunset), Open Vulnerabilities (orange/warm), Security Score (custom ScoreStatTile w/ mini SVG gauge ring, mint orbs), Active Agents (blue/cool).
- Main grid (lg:grid-cols-3, left span-2):
  - LEFT: Live Threat Feed (`orbs="cool"`, max-h-[420px] scrollbar-thin, AnimatePresence rows) + Open Findings Queue (`orbs="warm"` with Triage dropdown per row).
  - RIGHT: Agent Activity (`orbs="aurora"`, 5 agent rows) + Recent Activity (`orbs="trust"`, 8 audit logs, scrollable).
- Bottom: Active Incidents (`orbs="sunset"`) — aggregates critical threats + critical findings; mint checkmark empty state OR incident rows with "Investigate" button.

**Triage workflow (the visible proof of the finding lifecycle):**
- Each finding row has a Triage dropdown (shadcn DropdownMenu, glass-strong styled).
- Menu shows all 5 vuln lifecycle states (Triaging/Patching/Resolved/Accepted/False Positive) or secret states (Rotated/False Positive) + Reopen when applicable.
- Client-side mirrors the server state machine (`VULN_TRANSITIONS` / `SECRET_TRANSITIONS`) so invalid transitions render **disabled** with "n/a" — the analyst can never click a transition the server would reject.
- On select → `POST /api/findings { findingType, findingId, toStatus, reason }` → toast the real result (success: "Finding → {label}"; error: shows the allowed transitions) → optimistically update the row status → refresh findings + audit so the lifecycle trail is reflected.

**Polling (all cleaned up on unmount):** threats 5s, metrics 10s, agents 15s, audit 20s, findings 15s, "now" tick 1s.

**Design:** 90% monochromatic, accents (red/orange/mint/blue) only on severity/status/pills. Framer-motion stagger entrances with `ease: [0.16, 1, 0.3, 1]`. Uses the 3D orbs classes (`orbs-cool/warm/aurora/trust/sunset`) per spec. Honest empty states on every panel (FeedSkeleton shimmer during first load; mint checkmark when feeds are empty).

### 3. Navigation registration
- `src/lib/sentinelos/types.ts` — added `"soc"` to the `ModuleId` union.
- `src/components/sentinelos/app-shell.tsx` — added 9th nav item `{ id: "soc", label: "SOC", icon: Activity, short: "SOC" }` (Activity already imported). Appears in both sidebar and floating dock.
- `src/components/sentinelos/command-palette.tsx` — imported `Activity`; added `{ id: "soc", label: "Security Operations Center", icon: Activity, hint: "Unified live SOC" }` to ITEMS. Now searchable via ⌘K.
- `src/app/page.tsx` — imported `SecurityOperationsCenter`; added `{activeModule === "soc" && <SecurityOperationsCenter />}` branch.
- `src/lib/sentinelos/store.ts` — no change needed (re-exports `ModuleId` from types.ts, which was updated).

## Key decisions
1. **Added `/api/findings/list`** rather than falling back to vulnBySeverity counts — the spec's hard requirement is that "the triage workflow must actually call `/api/findings` and show the result". Without a real findings list, there would be nothing to triage. The new endpoint reads real DB rows (open vulns + un-rotated secrets).
2. **Mirrored the server state machine client-side** so the Triage menu is always honest — invalid transitions are disabled, not hidden, so the analyst sees the full lifecycle and understands why an action is unavailable from the current status.
3. **Local `AuditLogRow` interface** matching the real API shape (`actorLabel`, `timestamp: number | string`) instead of the out-of-sync global `AuditLog` type (which declares `actor: string` + `timestamp: number`). The enterprise module does the same.
4. **Custom `ScoreStatTile`** with an inline 56px SVG gauge ring rather than the full 140px `ScoreGauge`, to fit the 4-tile top row while still showing the ring + number + posture.
5. **`hover={false}` on feed cards** so the large Live Threat Feed / Open Findings Queue / Agent Activity / Recent Activity / Active Incidents cards don't lift on hover — only the stat tiles and incident Investigate buttons are interactive surfaces.

## Verification
- `bun run lint` → exit 0 (0 errors).
- Dev server: `GET / 200`, all API routes 200, no compile errors in dev.log.
- curl smoke tests: threats/live returns real CSRF events; dashboard/metrics returns securityScore 78 / posture B / 6 active threats / 24 blocked; agents/status returns 5 real agents; enterprise/audit returns real audit logs; findings/list returns `{"items":[]}` (honest empty — no open findings in DB right now).
- SOC reachable via sidebar (9th item), dock (9th icon), and ⌘K command palette.

## Files
- **Created:** `src/app/api/findings/list/route.ts`, `src/components/sentinelos/modules/soc.tsx`
- **Edited:** `src/lib/sentinelos/types.ts`, `src/components/sentinelos/app-shell.tsx`, `src/components/sentinelos/command-palette.tsx`, `src/app/page.tsx`
- **Worklog:** appended PHASE3-SOC entry to `/home/z/my-project/worklog.md`
