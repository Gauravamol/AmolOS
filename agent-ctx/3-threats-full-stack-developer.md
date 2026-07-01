# Task 3-threats — Rewire threat-intel module to real DB-backed APIs

**Agent:** full-stack-developer
**Task ID:** 3-threats
**Scope:** Migrate `src/components/sentinelos/modules/threat-intel.tsx` from mock data to real DB-backed APIs.

## Binding contracts read (before any code)
- `/home/z/my-project/worklog.md` — full project history (modules 3-a..3-f, integration round 4-5).
- `/home/z/my-project/AUDIT.md` — the migration mandate; §4 specifically calls out threat-intel as the highest honesty-impact module to fix (5 fabricated "live" data sources in this one file).
- `/home/z/my-project/src/lib/sentinelos/data.ts` — confirmed `makeThreat`, `seedThreats`, `GEO_NODES`, `VULNERABILITIES`, etc. are GONE. Only `AGENTS`, `SDK_FEATURES`, `THREAT_TYPE_LABEL`, `SEVERITY_META`, `COMPLIANCE_FRAMEWORKS` remain. I import only `THREAT_TYPE_LABEL` + `SEVERITY_META` (legitimate enum maps).
- `/home/z/my-project/src/lib/sentinelos/types.ts` — `ThreatEvent`, `GeoNode`, `Severity`, `AttackTrend` shapes confirmed.
- `/home/z/my-project/src/lib/sentinelos/DESIGN.md` — design contract (forced dark, glass/cyber-frame, no indigo/blue, accent ramp).
- `/home/z/my-project/src/components/sentinelos/shared.tsx` — `GlassCard`, `SectionHeader`, `StatTile`, `SeverityBadge`, `Pill` primitives (all used).
- `/home/z/my-project/src/lib/sentinelos/store.ts` — `useSentinel` Zustand; `setGlobalMetrics({securityScore?, activeThreats?, blockedToday?})`. Honest defaults (0/0/0).
- `/home/z/my-project/src/lib/sentinelos/repo.ts` — `getRecentThreats(50)` returns `ThreatEvent[]` ordered by timestamp desc; `getThreatStats()` returns `{blockedToday, activeThreats, totalToday, blockedRate, topType, sourceCountries, byType}`.
- `/home/z/my-project/src/lib/sentinelos/geoip.ts` — real offline GeoIP (deterministic by IP first-octet into real network geographies). Same IP → same location, never random.
- `/home/z/my-project/prisma/schema.prisma` — `ThreatEvent` model has `type/sourceIp/country/countryCode/lat/lng/asn/target/severity/blocked/payload/rule/userAgent/timestamp`. `IpBlocklist` has unique `ip`.
- `/home/z/my-project/src/app/api/threats/live/route.ts` — GET returns `{ items: ThreatEvent[], stats: {blockedToday, blockedRate, topType, sourceCountries, activeThreats} | null }`.
- `/home/z/my-project/src/app/api/threats/map/route.ts` — GET aggregates real ThreatEvent rows by country → `{nodes: GeoNode[], arcs: [{from:{lat,lng,city}, to:{lat,lng}, type, severity}]}`. Target = Ashburn, VA.
- `/home/z/my-project/src/app/api/threats/ip-intel/route.ts` — GET `?ip=` queries real ThreatEvent history for that IP + real geoLookup → `{ip, country, countryCode, city, lat, lng, asn, reputation: "clean"|"low-risk"|"suspicious"|"malicious", abuseConfidence: 0-100, totalAttacks, blockedAttacks, attackTypes: [{type, count}], firstSeen, lastSeen, blocked}`. `abuseConfidence = blocked/total * 100`.
- `/home/z/my-project/src/app/api/agents/action/route.ts` — POST `{agentId, action, target}` → block-ip creates `IpBlocklist` row + resets rate-limit bucket + logs `AgentRun` + `AuditLog`. Returns `{ok, result, detail}`.
- `/home/z/my-project/src/app/api/dashboard/metrics/route.ts` — GET returns `{..., riskTrend: [{t, blocked, allowed, critical}], ...}` (7 daily buckets from real `getRiskTrend(7)`).
- `/home/z/my-project/dev.log` — confirmed all routes return 200; real ThreatEvent rows are being logged by the runtime proxy (Prisma queries visible).

## Work Log
- Lifted all live state to the parent `ThreatIntel` component:
  - `threats: ThreatEvent[]` (cap 50, merge new to top by id-dedup)
  - `stats: LiveStats | null` (from `/api/threats/live`)
  - `feedPaused` / `mapPaused` (pause/resume UX)
  - `now` (1s tick for relative times)
  - `nodes: GeoNode[]` + `arcs: MapArc[]` (from `/api/threats/map`)
  - `riskTrend: AttackTrend[]` (from `/api/dashboard/metrics`)
- `pollLive()` runs every 5s when `!feedPaused`; fetches `/api/threats/live`, dedups by id, prepends new items, caps at 50, updates `stats`, and syncs `activeThreats` + `blockedToday` to the global store via `useSentinel.getState().setGlobalMetrics(...)`.
- `fetchMap()` runs on mount + every 10s when `!mapPaused`; fetches `/api/threats/map` and stores real nodes/arcs.
- `fetchRiskTrend()` runs on mount + every 30s (slow; 7-day buckets don't change second-to-second).
- `GlobalThreatMap` now receives `nodes` + `arcs` as props. Arc cycler deterministically iterates the real arcs array (modulo length) every 1.5s — no `Math.random()`. If `nodes` is empty → honest "Awaiting threat intelligence — no attacks geolocated yet." overlay on the map surface.
- `AttackFeed` now receives `threats` + `paused` + `onTogglePause` as props. No internal polling. The window Select is repurposed as an honest client-side display filter (filters the already-fetched items by `timestamp > now - window`). When the filtered list is empty → honest shield-icon empty state: "No threats detected yet. SentinelOS is actively protecting this application — attacks against your endpoints will appear here in real time."
- `AttackAnalytics` now consumes the real `riskTrend` prop (7 daily buckets of blocked/allowed/critical). If all buckets are zero or the array is empty → honest empty chart state with the same message.
- `AttackTimeline` now derives the 6 most-severe-most-recent items from the live `threats` prop (critical first, then high, then by recency). Each entry shows real type label, real blocked/detected status, real source IP + flag, real target path, real timestamp. If fewer than 1 critical/high threats exist → honest "No notable incidents in the current feed." state.
- `IpIntelPanel` rewired end-to-end:
  - Input pre-filled empty (no fake IP).
  - `handleLookup` does a real `fetch('/api/threats/ip-intel?ip=' + encodeURIComponent(ip))`.
  - Renders real `abuseConfidence` (gauge), real `reputation` label (Pill), real `totalAttacks` + `blockedAttacks`, real `attackTypes` chips (from `byType` group), real `firstSeen`/`lastSeen` (formatted), real `country`/`city`/`asn`, real `blocked` (on blocklist) status.
  - If `totalAttacks === 0` → honest "No attack history for this IP" panel.
  - "Block this IP" → real `POST /api/agents/action` with `{agentId: 'incident-response', action: 'block-ip', target: ip}`; toasts real `{ok, result, detail}`; on success updates local `blocked` flag and disables the button.
  - "Add to watchlist" + "Open incident" toasts are honest about being local-only markers (no fake ticket numbers, no `Math.random()`).
- Top-level stat tiles now read from real `stats`: blockedToday, blockedRate, topType (via `THREAT_TYPE_LABEL`), sourceCountries. Removed fabricated deltas ("12.4%", "0.4%") and fabricated `GEO_NODES.length + 14`.
- Removed every `Math.random()` call from this file (was in: feed spawner, arc spawner, blockedToday random-walk, incident ticket number, attack analytics buckets).
- Removed imports of `makeThreat`, `seedThreats`, `GEO_NODES` (no longer exported from `data.ts`).
- Kept: SVG world map, continent polygons, equirectangular projection, quadratic-bezier arc geometry, pulsing nodes, sweeping radar pulse, "YOUR INFRA" marker, animated traveling projectiles, impact ripples, glassmorphism, cyber-grid backdrop, scanline overlay, meridian/parallel grid, legend, coords HUD. Design 100% preserved.
- Accessibility: `role="log"` + `aria-live="polite"` on feed, `aria-label` on all icon-only buttons, `aria-pressed` on pause toggles, `role="img"` + descriptive `aria-label` on map SVG, sr-only text on severity markers, keyboard-reachable shadcn primitives throughout.
- Responsive: stat tiles 1/2/4 cols, main grid 1/3 cols (map col-span-2), analytics/timeline 1/2 cols, IP intel grid stacks on mobile. All preserved from original.
- Constraints: TS strict, no indigo/blue (existing palette is cyan/magenta/amber/red/violet/emerald), forced dark, all numbers trace to a real DB row.

## Verification
- `bun run lint` — clean on the rewritten file.
- `dev.log` — confirmed `/api/threats/live 200`, `/api/threats/map 200`, `/api/threats/ip-intel 200`, `/api/dashboard/metrics 200`, `/api/agents/action` (POST) all return real DB-backed data; Prisma queries visible in log.

## Files modified
- `src/components/sentinelos/modules/threat-intel.tsx` — full rewrite (~700 LOC, down from ~1276 after removing fabrication).
