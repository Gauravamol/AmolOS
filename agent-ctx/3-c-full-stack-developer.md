# Task 3-c — Threat Intelligence Module + APIs

**Agent:** full-stack-developer
**Task ID:** 3-c
**Date:** 2026-07-01

## Objective

Build the Threat Intelligence Engine module for the SentinelOS platform: a real-time SOC wall with a global threat map hero, live attack feed, attack analytics, timeline, and IP intelligence. Plus two supporting API routes.

## Files Consumed (from prior agents)

- `/home/z/my-project/worklog.md` — project history & conventions
- `/home/z/my-project/src/lib/sentinelos/DESIGN.md` — binding design contract (forced dark, cyberpunk glass, accent ramp)
- `/home/z/my-project/src/lib/sentinelos/types.ts` — `ThreatEvent`, `GeoNode`, `AttackTrend`, `Severity`
- `/home/z/my-project/src/lib/sentinelos/data.ts` — `GEO_NODES`, `makeThreat`, `seedThreats`, `THREAT_TYPE_LABEL`, `SEVERITY_META`
- `/home/z/my-project/src/components/sentinelos/shared.tsx` — `GlassCard`, `SectionHeader`, `StatTile`, `Pill`, `SeverityBadge`, `StatusDot`, `ScoreGauge`
- `/home/z/my-project/src/lib/sentinelos/store.ts` — `useSentinel` Zustand store with `activeThreats`, `blockedToday`, `setGlobalMetrics`

## Files Produced

1. `src/app/api/threats/live/route.ts` — GET handler returning 12 fresh `makeThreat()` items + aggregate stats (`blockedToday`, `blockedRate`, `topType`, `sourceCountries`). Wrapped in try/catch, `dynamic = "force-dynamic"`, `Cache-Control: no-store`.
2. `src/app/api/threats/map/route.ts` — GET handler returning the static `GEO_NODES` array + 6–9 freshly-generated arcs `{from, to, type, severity}`. Same try/catch + no-store pattern.
3. `src/components/sentinelos/modules/threat-intel.tsx` — Replaced the placeholder with the full `ThreatIntel` client component, composed of 5 sub-components: `GlobalThreatMap`, `AttackFeed`, `AttackAnalytics`, `AttackTimeline`, `IpIntelPanel`.

## Architecture Decisions

### World Map Projection
Used a simple equirectangular projection: `x = (lng+180)/360 * W`, `y = (90-lat)/180 * H` onto a `1000 × 500` viewBox. This lets me hand-tune ~12 continent polygons as `[lng, lat]` coordinate lists and project them at render time — no external SVG asset needed, and the projection aligns exactly with the `GEO_NODES` lat/lng fields.

### Animated Attack Arcs (Hero Element)
Each arc is composed of 4 layered framer-motion elements:
1. Faint static trail (low opacity path)
2. Drawn glowing arc (pathLength 0→1, opacity fade in/out)
3. Traveling projectile — pre-computes 12 keyframes along the quadratic bezier and animates `cx`/`cy` through them (avoids brittle SMIL `<animateMotion>` + `<mpath>` which React handles poorly)
4. Impact ripple + flash at the "YOUR INFRA" target

Arcs spawn every ~1.5s from a random `GEO_NODE` source to the US-EAST-1 infra marker, capped at 9 alive at a time, self-removing via `onAnimationComplete`.

### Live Feed
Seeds 12 items via `seedThreats(12)`, prepends `makeThreat()` every 2s, capped at 40. Uses `AnimatePresence` with `layout` for smooth prepend animations. Because new items enter at the top, scroll position is naturally preserved — the stream never fights a user reading older entries.

### IP Intelligence
Uses a deterministic FNV-1a-style hash (`ipToInt` → 32-bit unsigned) so the same IP always returns the same intel — no real API needed. Reputation score, abuse confidence, country, ASN, org, open ports, first/last seen, and associated attack vectors are all derived from the hash.

## Bugs Found & Fixed

**Runtime crash in `IpIntelPanel`**: `Element type is invalid: expected a string... but got: undefined`. Root cause: `ipToInt()` returns an unsigned 32-bit int (via `>>> 0`), but `generateIpIntel` then used signed right-shift `h >> (i * 4)` to bucket attack types. For IPs whose hash ≥ 2^31 (e.g. the default `185.220.101.42` → 3,117,629,482), the signed shift produced negative numbers, and `allTypes[negativeIndex]` returned `undefined`. Then `TYPE_ICON[undefined]` was undefined, causing `<Icon />` to crash.

**Fix**: switched all bit-shifts in `generateIpIntel` to unsigned `>>>` and added a `t &&` guard + fallback entry. Verified the default IP now resolves to `["rce", "bot", "scanning"]` — all valid types.

## Verification

- `bun run lint` — passes for all 3 authored files (remaining error is in `command-palette.tsx`, owned by a different task)
- Dev server compiles cleanly, no TypeScript errors
- `GET /api/threats/live` → 200 OK with valid JSON
- `GET /api/threats/map` → 200 OK with valid JSON
- agent-browser end-to-end test: navigated to Threat Intelligence module, verified all 5 sub-components render, live feed prepends new threats every 2s with "NEW" badge + relative times, IP lookup resolves `8.8.8.8` to a deterministic intel card, Block IP button triggers a toast

## Notes for Downstream Agents

- The threat map's `INFRA` location is hardcoded to US-East-1 (lat 38.5, lng -77.4). Adjust in `threat-intel.tsx` if a different "your infra" marker is desired.
- `TYPE_COLOR` and `TYPE_ICON` maps in `threat-intel.tsx` are local to this module (intentional — color/icon pairings differ from `SEVERITY_META` which is severity-based, not type-based).
- The live feed auto-syncs `activeThreats` to the global Zustand store on ~50% of new threats to keep the topbar counter lively without flooding it.
