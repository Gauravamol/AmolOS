# SentinelOS — Design Contract (READ BEFORE BUILDING MODULES)

All module components live in `src/components/sentinelos/modules/` and are rendered
inside the app shell. Follow these rules so the product feels cohesive.

## Theme
- App is FORCED dark (html.dark). Do not add light-mode toggles.
- Background is set globally (deep space gradient). Do not paint solid opaque
  backgrounds over the whole viewport — let the Three.js + gradient show through.
- Accent ramp (CSS vars / classes):
  - cyan `--cy-cyan` → `.accent-cyan` (primary, info, links)
  - magenta `--cy-magenta` → `.accent-magenta` (alerts, AI)
  - emerald `--cy-emerald` → `.accent-emerald` (safe, success, resolved)
  - amber `--cy-amber` → `.accent-amber` (warning)
  - violet `--cy-violet` → `.accent-violet`
  - red `--cy-red` → `.accent-red` (critical, blocked)
- Gradient text: `.text-gradient-cyber`

## Glass surfaces (use these, do not reinvent)
- `.glass` — default floating card (subtle, blurred, translucent)
- `.glass-strong` — denser panel (sidebars, drawers, command palette)
- `.glass-hover` — add to interactive cards for cyan border glow on hover
- `.cyber-frame` — animated gradient border wrapper (use sparingly for hero CTA)
- `.cyber-grid` — faint grid overlay (use for chart/map backdrops)

## Effects
- Glow text: `.text-glow-cyan / -magenta / -emerald`
- Live status dot: `<span className="pulse-dot accent-emerald">●</span>`
- Loading shimmer: `.scanline`
- Threat ticker: `.marquee`
- Terminal cursor: `.cursor-blink`

## Components
- Prefer shadcn/ui (`@/components/ui/*`) for primitives: Card, Button, Badge,
  Progress, Tabs, Table, Dialog, Tooltip, DropdownMenu, Avatar, ScrollArea.
- Use `framer-motion` for entrance/hover/stagger animations. Keep them subtle.
- Use `recharts` for all data viz (charts are themed via `--chart-1..5`).
- Icons: `lucide-react`.

## Layout rules
- Each module is a default-exported client component receiving no required props.
- Wrap module content in a section with generous vertical spacing (`space-y-6`).
- Section header pattern: small mono kicker (`.font-mono text-xs accent-cyan`),
  then large heading, then optional description in `text-muted-foreground`.
- Cards: `glass glass-hover rounded-xl p-5` is the default.
- Long lists: `max-h-96 overflow-y-auto scrollbar-thin`.
- Numbers/stats: `font-mono tabular-nums`.

## Data
- Types are in `src/lib/sentinelos/types.ts`. Import from there.
- Shared simulated datasets are in `src/lib/sentinelos/data.ts`.
- Live/streaming data comes from API routes under `src/app/api/...`.
- Global nav state: `useSentinel` Zustand store (`@/lib/sentinelos/store`).

## Footer
- A global sticky footer is rendered by the app shell. Modules must NOT render
  their own page-level footer. Use `min-h-screen flex flex-col` semantics.

## Accessibility
- All interactive elements keyboard reachable; use shadcn primitives (already a11y).
- Provide `aria-label` on icon-only buttons.
- Color is never the only signal — pair with icon + text for severity.
