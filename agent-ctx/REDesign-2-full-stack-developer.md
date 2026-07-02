# Task REDesign-2 — Redesign AI reviewer + pentest modules to Liquid Glass

**Agent:** full-stack-developer
**Task ID:** REDesign-2
**Scope:** Visual-only redesign of `src/components/sentinelos/modules/ai-reviewer.tsx` and `src/components/sentinelos/modules/pentest.tsx` from cyberpunk aesthetic to the new Liquid Glass design language. All real data logic preserved.

## Binding contracts read (before any code)
- `/home/z/my-project/src/lib/sentinelos/DESIGN.md` — the Liquid Glass design contract (top section is authoritative; old cyberpunk section at bottom is deprecated).
- `/home/z/my-project/src/app/globals.css` — the new design system (`.glass`, `.glass-strong`, `.glass-float`, `.glass-active`, `.glass-reactive`, `.glass-divider`, `.shimmer`, `.status-dot`, `text-accent-blue/purple/mint/orange/red`, `--ac-*` tokens).
- `/home/z/my-project/src/components/sentinelos/shared.tsx` — NEW shared primitives (GlassCard, SectionHeader, StatTile, SeverityBadge, StatusDot, ScoreGauge, Pill, GlassButton). Pill/StatTile accent ramp = {default, blue, purple, mint, orange, red}.
- `/home/z/my-project/src/components/sentinelos/app-shell.tsx` — shell layout context. Modules render inside `<main>` with `space-y-6`. No page-level footers.
- Existing `ai-reviewer.tsx` (977 LOC) — confirmed uses real `/api/security/review` (POST `{ code, language }` → `CodeReviewResult`).
- Existing `pentest.tsx` (820 LOC) — confirmed uses real `/api/pentest/run` (POST `{ target }` → `{ vectors: PentestVector[], report: PentestReport }`), real client-side JSON Blob export.

## Forbidden classes removed
- `accent-cyan`, `accent-magenta`, `accent-emerald`, `accent-amber` (old system)
- `text-glow-*`
- `cyber-frame`, `cyber-grid`
- `scanline`, `cursor-blink`, `pulse-dot`
- `font-mono` on body text (kept only for code/payloads/logs/diff)
- Neon cyan/magenta/fuchsia gradient buttons
- `pentest://` URL, `amolos@review` prompt, `exploit_agent@amolos` prompt

## Tone ramp migration (strict — new shared primitives only accept these 6 tones)
- `cyan` → `blue`
- `magenta` → `purple`
- `emerald` → `mint`
- `amber` → `orange`
- `muted` → `default`

## Work Log
- Read all 4 binding files (DESIGN.md, globals.css, shared.tsx, app-shell.tsx) before any edits.
- Read both existing module files in full to inventory data logic that must be preserved.
- Rewrote `src/components/sentinelos/modules/ai-reviewer.tsx` end-to-end:
  - Kept: SAMPLE_SNIPPET, LANGUAGES, CATEGORY_META (tones remapped), SCAN_STEPS, RECENT_SCANS, handleAnalyze/handleApplyFix/handleGeneratePR/handleClear/handleLoadSample, state shape, fetch to /api/security/review, posture scoring (A/B/C/D/F by riskScore), inverseScore for gauge, appliedFixes Set, prCreated flag, fixesApplied counter.
  - Changed: SectionHeader kicker "AI Security Review" / title "AI Security Reviewer". Editor panel is a GlassCard with a dark inner `bg-black/30` code surface (NOT neon border). Analyze button is `GlassButton variant="primary"` (white bg, black text) with `.shimmer` overlay during loading. LoadingState replaced terminal mock with clean "Pipeline" section showing scan steps with mint CheckCircle2 (completed) / blue Loader2 spin (active). EmptyState is a centered icon tile + heading + copy + 6 category Pills. Findings are rounded-xl rows with SeverityBadge + category Pill + rule + line button + dark inner snippet block + minimal ConfidenceMeter + Apply auto-fix GlassButton. DiffView uses tinted background lines (red `−` on `bg-red-500/[0.05]`, mint `+` on `bg-emerald-500/[0.05]`). PRSummaryCard is a clean mint-tinted glass card with PR # + branch + diff stats + risk-reduction copy + checkmark fix list. RecentScans is a minimal glass strip.
- Rewrote `src/components/sentinelos/modules/pentest.tsx` end-to-end:
  - Kept: launchScan (POST /api/pentest/run), exportReport (real Blob download), pastRuns state, derived stats from run.vectors, chartData from real vectors, remediationChecks state, elapsed timer, EXPECTED_VECTOR_COUNT, honest loading shimmer (no fabricated per-vector timing), honestly-disabled ticketing button.
  - Changed: SectionHeader kicker "Penetration Testing" / title "AI Penetration Testing". Stats use 4 StatTiles with new accent ramp. Target input is a GlassCard with Input + GlassButton primary "Launch". Run log panel is a GlassCard with header strip (Activity icon, "Scan log" label, target, status Pill with soft status-dot), overall progress bar (blue accent, indeterminate while running), and CLEAN log body `bg-black/20` with `.shimmer` overlay. Log lines use minimal tags `[INFO]` `[PASS]` `[BLOCKED]` `[FAIL]` `[SYS]` colored with accent-blue/mint/mint/red/muted — NO `exploit_agent@amolos` prompt, NO `cursor-blink`. Vectors grid: each vector is a GlassCard with status-colored icon tile + name + category Pill + status Pill + detail + expandable dark-inner-block payload. Pre-run "Queued" checklist cards. Report: GlassCard with Executive Summary + ScoreGauge (coverage) + critical/remediation stat tiles + remediation checklist (clean ring circle unchecked / mint CheckCircle2 checked) + Export GlassButton primary + honestly-disabled ticketing GlassButton default with Tooltip. Chart: recharts stacked BarChart, monochrome + accent tints (pass=#30d158 mint, blocked=#ff9f0a orange, fail=#ff453a red). Tooltip styled as clean glass popover. Recent runs: GlassCard with honest empty state OR list of past runs.
- Animations: framer-motion `ease: [0.16, 1, 0.3, 1]` per design contract, stagger via small `delay` props, layout animations on findings list and vector expand.
- Verified `bun run lint` → clean (0 errors, 0 warnings).
- Verified `bunx tsc --noEmit` → zero errors in ai-reviewer.tsx and pentest.tsx. (Pre-existing errors in threat-intel.tsx, security-agents.tsx, api/pentest/run/route.ts are owned by other tasks and out of scope.)
- Verified dev.log: hot reloads compile cleanly; modules render without runtime errors.

## Stage Summary
- Files modified:
  - `src/components/sentinelos/modules/ai-reviewer.tsx` — full visual rewrite to Liquid Glass.
  - `src/components/sentinelos/modules/pentest.tsx` — full visual rewrite to Liquid Glass.
- Key design decisions:
  - Tone ramp migration (cyan→blue, magenta→purple, emerald→mint, amber→orange, muted→default) is strict — the new shared primitives only accept the 6 new tones.
  - Code surfaces are dark inner blocks (`bg-black/30`/`bg-black/40`) wrapped inside GlassCards — "code in glass" feel without neon.
  - Loading states use `.shimmer` (subtle white wash) instead of `.scanline`.
  - Log tags `[INFO]/[PASS]/[BLOCKED]/[FAIL]/[SYS]` replace the old hacker shorthand `[*]/[+]/[~]/[!]/[#]`.
  - DiffView uses tinted backgrounds rather than neon text colors (GitHub-style).
  - ScoreGauge reused for both AI reviewer (security, inverted risk) and pentest (coverage) — "Apple Health ring" feel.
  - Remediation checklist uses clean empty-ring circle for unchecked + mint CheckCircle2 for checked.
  - All framer-motion transitions use `ease: [0.16, 1, 0.3, 1]` (VisionOS smooth spring).
  - Generous padding (p-5/p-6 on cards, gap-3/gap-4 grids), rounded-2xl on cards, rounded-xl on inner blocks.
- Quality bar: "Apple built a cybersecurity OS." Premium, soft, elegant. No neon, no scanlines, no hacker terminal prompts, no cursor-blink. Real data flows untouched. Responsive (mobile-first 1-col, sm: 2-col, lg: 2-3 col grids). Accessible (aria-label on icon-only buttons, aria-expanded on expandable vectors, keyboard-reachable shadcn primitives). 60fps (GPU-accelerated transforms only).
