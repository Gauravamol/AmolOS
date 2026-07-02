# AmolOS — Liquid Glass Design Contract (READ BEFORE BUILDING MODULES)

## Design Philosophy
AmolOS is a **Liquid Glass Operating System**. Inspired by Apple VisionOS, Material 3,
and Linear. The interface must feel elegant, human, soft, premium, alive, organic, minimal.

**NOT cyberpunk. NOT hacker-themed. NOT neon. NOT futuristic-AI-dashboard.**
Think: "Apple built a cybersecurity operating system."

## Color System — 90% Monochromatic
- Background: deep dark graphite gradient (set globally, don't override)
- Surfaces: real glass translucency (white at low opacity + heavy blur)
- Text: pure white / soft white / graphite gray (muted-foreground)
- **Accents used SPARINGLY (max 10% of visual surface):**
  - `text-accent-blue` (#0a84ff) — primary actions, active states
  - `text-accent-purple` (#bf5af2) — AI features
  - `text-accent-mint` (#30d158) — success, safe, resolved
  - `text-accent-orange` (#ff9f0a) — warning, investigating
  - `text-accent-red` (#ff453a) — critical, blocked, destructive

## Glass Surfaces (use these, do NOT reinvent)
- `.glass` — standard translucent surface (blur 40px, white@5.5%, edge highlight)
- `.glass-strong` — denser panel (blur 60px, white@8%) — sidebar, dock, popovers
- `.glass-float` — cards that lift on hover (adds translateY + shadow on hover)
- `.glass-active` — selected/pressed state (white@12%)
- `.glass-reactive` — pointer-reactive sheen (add to cards for mouse light tracking)
- `.glass-divider` — hairline gradient divider

## Components (from shared.tsx)
- `GlassCard` — the core surface. Props: `hover`, `delay`, `reactive`. Always rounded-2xl.
- `SectionHeader` — editorial header (kicker + title + description + action)
- `StatTile` — minimal stat with icon + optional accent
- `SeverityBadge` — monochrome-first severity pill
- `StatusDot` — soft pulse (no neon)
- `ScoreGauge` — smooth ring with gradient
- `Pill` — soft pill with optional accent tone
- `GlassButton` — glass / primary / ghost variants

## Typography
- Font: Geist Sans (already set globally)
- Headings: `font-semibold tracking-tight` — spacious, editorial
- Body: `text-sm leading-relaxed text-muted-foreground`
- Labels: `text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground`
- Numbers: `tabular-nums`

## Layout Rules
- Large breathing spaces. Content floats in glass containers.
- Cards: `rounded-2xl p-5` minimum
- Grid gaps: `gap-3` or `gap-4` (not tight)
- Section spacing: `space-y-6` between sections
- Long lists: `max-h-96 overflow-y-auto scrollbar-thin`
- The global app shell provides: floating top bar, floating sidebar, floating dock, ticker, footer.
  Modules render inside `<main>`. Do NOT add page-level footers.

## Animations — VisionOS-level
- Framer Motion with `ease: [0.16, 1, 0.3, 1]` (smooth spring-like)
- Stagger entrances with `delay` prop
- Hover: subtle `translateY(-2px)` + shadow deepening (handled by `.glass-float`)
- Module transitions: handled by app shell
- NO robotic linear transitions. NO neon pulsing. NO glitch effects.

## Shadows — Material 3 inspired
- Minimal, soft, color-tinted (handled by glass classes)
- NO heavy drop shadows. NO neon glow. NO `box-shadow` with colored light.

## Corners
- `rounded-xl` (0.75rem) for small elements
- `rounded-2xl` (1.25rem) for cards and panels
- `rounded-3xl` for large containers / overlays
- Consistent throughout. Organic curves, never sharp.

## What NOT to do
- ❌ Cyberpunk aesthetics, neon glows, scanlines, matrix effects
- ❌ `accent-cyan`, `accent-magenta`, `accent-emerald` classes (old system — removed)
- ❌ `text-glow-*` classes
- ❌ `cyber-frame`, `cyber-grid` classes
- ❌ Monospace fonts for body text (only for code snippets)
- ❌ Heavy borders, sharp corners, dense layouts
- ❌ Hacker terminal aesthetics (except small code-snippet blocks which are fine)

## Data
- Types in `src/lib/sentinelos/types.ts`
- Real data via API fetches (see existing module patterns)
- Global nav state: `useSentinel` Zustand store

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
- Gradient text: use `text-accent-blue` / `text-accent-purple` sparingly

## Glass surfaces (use these, do not reinvent)
- `.glass` — standard translucent surface (blur 40px, white@5.5%)
- `.glass-strong` — denser panel (blur 60px, white@8%) — sidebar, dock, popovers
- `.glass-float` — cards that lift on hover (translateY + shadow)
- `.glass-active` — selected/pressed state (white@12%)
- `.glass-reactive` — pointer-reactive sheen (add to cards for mouse light tracking)
- `.glass-divider` — hairline gradient divider

## Effects
- Live status dot: use the `StatusDot` component from shared.tsx
- Loading shimmer: `.shimmer`
- Threat ticker: `.marquee`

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
