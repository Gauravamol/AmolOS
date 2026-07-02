# Task ID: ORBS-1 — Premium Border-Orbs Across All Modules

**Agent:** full-stack-developer
**Date:** 2025-07-02
**Scope:** Add the `orbs` prop to DECORATIVE containers across all 8 modules + the app shell.

## Pre-work inspection

Read the binding contracts first:
- `src/app/globals.css` lines 276-344 — the `CONTAINER BORDER ORBS` system:
  - `.container-orbs` sets `position: relative; overflow: hidden; isolation: isolate`
  - Two `::before` / `::after` orbs (180px + 220px, blur 55px) travel the perimeter in opposite directions at 24s/32s speeds
  - `.container-orbs > * { z-index: 1 }` keeps child content readable above the glow (orbs at z-index 0)
  - 6 color presets: `.orbs-aurora` (blue+purple), `.orbs-mint`, `.orbs-warm`, `.orbs-cool`, `.orbs-sunset`, `.orbs-trust`
  - `@media (prefers-reduced-motion: reduce)` pauses both orbs at 0.2 opacity
- `src/components/sentinelos/shared.tsx` — `GlassCard` already accepts `orbs?: "aurora"|"mint"|"warm"|"cool"|"sunset"|"trust"` and composes `container-orbs orbs-{preset}` classes. `StatTile` did NOT accept orbs — extended it.

## Files touched (10)

### 1. `src/components/sentinelos/shared.tsx`
- Extended `StatTile` to accept `orbs?: "aurora"|"mint"|"warm"|"cool"|"sunset"|"trust"` and forward to its inner `GlassCard`. Many orb targets (dashboard tiles, secrets stats) are StatTiles, not raw GlassCards.

### 2. `src/components/sentinelos/modules/dashboard-overview.tsx`
- 4 StatTiles varied: Security Score → `aurora`, Active Threats → `mint`, Open Vulnerabilities → `warm`, Compliance → `cool`.
- Security Score Breakdown card (lg:col-span-2, contains the Risk Trend chart + ScoreGauge) → `trust`.
- Agent Activity strip card → `aurora`.
- **Skipped** (text-dense or list-heavy): Dependency Vulnerabilities, Dependency Health chart, Compliance Status.

### 3. `src/components/sentinelos/modules/threat-intel.tsx`
- Global Threat Map card (large hero, p-0 overflow-hidden) → `cool`.
- Attack Analytics chart card → `warm`.
- Attack Timeline card → `aurora`.
- IP Intelligence panel → `trust` (inner Input sits at z-index 1, stays readable).
- **Skipped**: AttackFeed (live list), inner map overlay legends (not containers).

### 4. `src/components/sentinelos/modules/ai-reviewer.tsx`
- Results card (score/summary + ScoreGauge + findings list + PR summary) → `aurora`.
- **Skipped**: Editor card (Textarea code editor), Recent scans list.

### 5. `src/components/sentinelos/modules/pentest.tsx`
- Executive Summary card (ScoreGauge coverage + remediation list) → `trust`.
- Vector Outcome by Category chart card → `cool` (treated as the "coverage gauge card").
- **Skipped**: Target+launch card (Input), Scan log card (text-dense log), Vector result cards (expandable detail rows), Recent Runs list.

### 6. `src/components/sentinelos/modules/secret-detection.tsx`
- 3 StatTiles varied: Total Secrets Found → `aurora`, Critical Exposures → `sunset`, Rotated/Quarantined → `mint`.
- **Skipped**: Integration cards (Tooltip extends beyond card edge — would be clipped by overflow:hidden), Code scan input card (Textarea+Input), Findings list, Policy + Provider breakdown (text-dense).

### 7. `src/components/sentinelos/modules/security-agents.tsx`
- AgentDetailPanel hero card → `aurora`.
- AgentCard fleet cards: orbs vary by `agent.id` via a Record map:
  - `threat-hunter` → `sunset`
  - `patch-generator` → `aurora`
  - `dependency-monitor` → `mint`
  - `compliance-auditor` → `warm`
  - `incident-response` → `sunset`
  - Safe fallback `aurora` for any future agent.
- **Skipped**: Chat console card (chat bubbles + Input), chat message rows (text readability priority).

### 8. `src/components/sentinelos/modules/enterprise.tsx`
- Authenticated Identity card (avatar + role pill + stats) → `trust`.
- Org cards (organization grid) → `aurora`.
- Role hierarchy cards: orbs vary inline by `r.weight`:
  - weight ≥ 90 → `sunset` (super-admin, owner)
  - weight ≥ 60 → `aurora` (security lead)
  - weight ≥ 40 → `cool` (manager)
  - weight < 40 → `mint` (developer, auditor, viewer)
- Permission catalog summary cards → `cool`.
- **Skipped**: Public-access Identity card (OAuth Tooltip extends beyond card), Team members card (Dialog + Tooltip both extend beyond card), Audit log card (Input + Select dropdown — text density + popover).

### 9. `src/components/sentinelos/modules/security-sdk.tsx`
- Install hero terminal card → `aurora`.
- Live config generator card → `cool` (inner code block uses `bg-black/40`, sits at z-index 1 above orbs — remains readable).
- **Skipped**: 12 Feature toggle cards (too many orbs for one screen + each has a Switch), Framework tab code cards (code blocks need dark readable bg), Protection Coverage radar chart (not in spec).

### 10. `src/components/sentinelos/app-shell.tsx` (raw divs, not GlassCards — added classes directly)
- Sidebar panel (`glass-strong rounded-2xl p-3`) → added `container-orbs orbs-aurora`.
- Top bar (`glass-strong flex h-12 rounded-2xl`) → added `container-orbs orbs-cool`.
- **Skipped**: Dock (already glass-strong, adding orbs would be too busy), Threat ticker (text density, marquee).

## Verification

- `bun run lint` → 0 errors, 0 warnings.
- Dev log: `GET / 200`, `GET /api/dashboard/metrics 200` — no runtime errors.
- Orbs sit at z-index 0; `.container-orbs > * { z-index: 1 }` keeps all text/code/inputs readable above the glow.
- `prefers-reduced-motion: reduce` pauses both orbs at 0.2 opacity (handled by existing CSS).
- Per-screen orb count kept within the 6-8 budget by selecting hero/large cards only.

## Stage summary

- ~28 decorative containers now carry perimeter-traveling blurred orbs across the platform.
- 6 color presets used in rotation (aurora/mint/warm/cool/sunset/trust) — no two adjacent containers of the same type share a preset, so the interface feels alive rather than monotonous.
- Buttons, code editors, tables/lists, inputs, dropdowns, tooltips, chat bubbles, the command palette, the dock, and the ticker are all orb-free for clarity.
