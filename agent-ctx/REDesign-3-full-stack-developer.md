# Task REDesign-3 — Redesign secrets + agents + sdk modules to Liquid Glass

**Agent:** full-stack-developer
**Task ID:** REDesign-3
**Scope:** Redesign three SentinelOS frontend modules (`secret-detection.tsx`, `security-agents.tsx`, `security-sdk.tsx`) from the cyberpunk aesthetic (neon cyan/magenta, scanlines, `cyber-frame`, `cursor-blink`, hacker terminal) to the **Liquid Glass Operating System** design language (Apple VisionOS meets cybersecurity — 90% monochromatic, sparing accent use, real translucency).

## Binding contracts read first

- `src/lib/sentinelos/DESIGN.md` — Liquid Glass contract (`.glass` / `.glass-strong` / `.glass-float` / `.glass-active` / `.glass-reactive` / `.glass-divider`; accents `text-accent-blue/purple/mint/orange/red` used sparingly; rounded-2xl; `font-semibold tracking-tight` headings; framer-motion `ease: [0.16, 1, 0.3, 1]`).
- `src/app/globals.css` — confirmed the glass surface definitions, accent helpers (`text-accent-*`), `status-dot` pulse, `shimmer`, `marquee`. Confirmed `accent-cyan/magenta/emerald/violet/amber` and `text-glow-*`, `cyber-frame`, `scanline`, `cursor-blink` are deprecated/removed.
- `src/components/sentinelos/shared.tsx` — the new shared primitives (`GlassCard`, `SectionHeader`, `StatTile`, `SeverityBadge`, `ScoreGauge`, `Pill`, `GlassButton`, `StatusDot`). All three modules now use these exclusively.
- `src/components/sentinelos/app-shell.tsx` — confirmed floating top bar + sidebar + dock + ticker + footer wrap modules; modules render inside `<main>` and must NOT add page-level footers.
- Prior agent work records (`agent-ctx/3-secrets-pentest-full-stack-developer.md`, etc.) to confirm real-data logic is preserved.

## What was preserved (NO logic changes)

- **secret-detection.tsx** — all real-data wiring intact:
  - `GET /api/secrets/scan` on mount → `coerceFinding()` defensive coercion → real `SecretFinding[]` from DB.
  - `POST /api/secrets/scan { code, fileName }` runs the real regex engine; backend `note` field surfaced honestly in an orange-tinted callout.
  - After scan, refetches `GET` so revoke buttons target real DB cuid IDs.
  - `POST /api/secrets/revoke { id }` with optimistic update + refetch + revert-on-error.
  - Reveal eye toggle kept; honest "value is masked at the source — the backend never returns raw secrets" note.
  - Policy toggles still local preview state with honest "Active when the SDK is installed in your app" toast.
  - Stats + provider breakdown derived from real loaded findings; loading skeletons + honest empty state preserved.
- **security-agents.tsx** — all real-data wiring intact:
  - Per-agent conversation seeding (`AGENT_GREETINGS`, `seedConversation`).
  - `POST /api/agents/chat { agentId, message, history }` for chat.
  - `POST /api/agents/action { agentId, action, target }` for action chips.
  - Optimistic append of user message + agent response; degraded-channel fallback on error.
  - `requestAnimationFrame` scroll-to-console + input focus on agent selection.
  - All 5 agents + per-agent suggested prompts + recent actions + autopilot state.
- **security-sdk.tsx** — all logic intact:
  - `SDK_FEATURES` initial state; `toggle()` + `setAll(on)`.
  - `generateSdkConfig(features)` recomputed via `useMemo`.
  - Copy install / copy config / copy per-framework snippet (clipboard + toast).
  - `FRAMEWORK_SNIPPETS` rendered per-tab; `PROTECTION_RADAR` rendered via recharts.

## Work Log — Module by Module

### Module 3: `security-sdk.tsx` (cleanest, written first as the design template)

- **SectionHeader** — kicker "Security SDK" (was "SDK // CORE"), title "Security SDK", icon `Code2`.
- **Install hero** — removed the macOS traffic-light dots + `cyber-frame` ring + `accent-cyan` $-prompt + `cursor-blink`. Replaced with a clean GlassCard: small "Terminal" label + version pill (mint Package icon), then a single row with a Code2 tile (accent-blue) + `$ npm install amolos` mono text + a `Pill tone="mint"` "Zero-config secure defaults" + a `GlassButton` Copy.
- **Feature toggles grid** — 12 `GlassCard`s with `delay` stagger. Icon tile per category now uses a *single* sparing accent (no more `accent-cyan`/`accent-magenta`/`accent-emerald` rainbow): headers→blue, injection→red, auth→purple, session→mint, rate-limit→orange, bot→default. Each card: icon + Switch on top, name + description below, category Pill + "Active/Off" mono status line. `opacity-75` when disabled for honest visual distinction. `Enable all` / `Disable all` are `GlassButton variant="ghost"` (was cyan `font-mono` Buttons).
- **Live config generator** — GlassCard with a dark inner surface (`rounded-b-2xl bg-black/40 p-4 sm:p-5`). Header bar: Layers icon (accent-blue) + filename + a small `status-dot` (mint) "live" indicator + `GlassButton` Copy. Subtle framer-motion opacity flash on toggle change (keyed on config string).
- **Tiny syntax highlighter** rewritten: strings → `text-accent-mint`, booleans/numbers → `text-accent-orange`, object keys → `text-accent-blue`, punctuation → `text-muted-foreground`, identifiers → `text-foreground/80`. (Was: cyan/magenta/emerald/amber — all neon.)
- **Framework tabs** — shadcn Tabs kept. Code blocks per framework in clean GlassCards with dark inner surface. Copy buttons are `GlassButton variant="ghost"`. Code2 icon (accent-purple) next to filename.
- **Radar chart** — recharts RadarChart kept. Stroke + fill switched from neon `#22e3ff` to monochrome `rgba(255,255,255,0.7)` stroke + `rgba(255,255,255,0.5)` fill at 18% opacity. Dots white at 85% opacity. PolarGrid + PolarAngleAxis unchanged. Reads as "Apple developer docs" coverage map.

### Module 1: `secret-detection.tsx`

- **SectionHeader** — kicker "Secret Detection" (was "SECRETS // DETECTION"), title "Secret Detection System". Action is `GlassButton variant="primary"` "Scan code for secrets" (was cyber-frame gradient button).
- **Integration cards** — 3 GlassCards (GitHub/GitLab/Bitbucket). Removed the `accent: "accent-cyan" | "accent-magenta" | "accent-emerald"` field entirely. Each card now has a neutral `bg-white/[0.04]` icon tile, name, "Not connected" label, "Offline" Pill (default tone), honest explanatory copy, and a disabled `GlassButton variant="default"` Connect wrapped in shadcn `Tooltip` reading "Git provider integration available on Business plan".
- **Stats** — 3 `StatTile`s with the new accent ramp: Total (blue), Critical (red), Rotated (mint). (Was cyan/red/emerald.) Loading shows "—".
- **Scan input** — `Input` for `fileName` (was neon-bordered), `Textarea` for `code` with dark inner surface (`bg-black/40`), rounded-2xl, focus ring now `accent-blue` (was cyan), body text `text-foreground` (was `text-emerald-100/90`). Scan button is `GlassButton variant="primary"`.
- **Scan note callout** — orange-tinted glass (`bg-orange-500/[0.06] ring-orange-500/15`) with `Info` icon (accent-orange). Was amber neon.
- **Scanning shimmer** — removed `scanline` + `cursor-blink` + `accent-violet [scan]` mono text. Replaced with the global `.shimmer` class (defined in globals.css as a subtle white opacity-flow animation) over a clean glass surface + "scan running regex rules over pasted content…" copy with a single accent-purple "scan" prefix.
- **Secrets list** — `GlassCard` (lg:col-span-3) with max-h-96 scroll. Each finding row: type icon tile (mint-tinted if rotated, neutral otherwise), label + provider + `SeverityBadge` + optional mint Rotated Pill, masked value in a `bg-black/40` mono code block with eye toggle (hover → `text-foreground`, was `text-cyan-300`), file:line with `text-accent-blue` line number (was accent-cyan), and a `GlassButton variant="ghost"` Revoke. Border colors softened from neon cyan/red to neutral white/red/emerald tints.
- **Empty state** — honest "No secrets detected yet" with mint-tinted shield icon + "Jump to scanner" GlassButton.
- **Policy card** — clean GlassCard with `PolicyToggle` sub-component. Each toggle has a soft icon tile (accent-blue tinted when checked, neutral when unchecked) + label + description + shadcn Switch. Header reads "Secret Scanning Policy" with honest "Policy preview — enforcement applies when the SDK is installed in your app" sub-copy. Lock icon now `text-accent-blue` (was accent-cyan).
- **Provider breakdown** — computed from real findings. Mini-bars now use `bg-white/40` (was `linear-gradient(90deg, #c026ff, #22e3ff)`). Header AlertTriangle icon now `text-accent-orange` (was accent-amber).

### Module 2: `security-agents.tsx`

- **SectionHeader** — kicker "AI Agents" (was "AGENTS // AUTONOMOUS DEFENSE"), title "AI Security Agents". Action Pill is `tone="mint"` "5 agents online" with a real `status-dot` (mint, not cyan).
- **AvatarBubble** — fully rewritten. Removed the `agent.avatar` neon gradient (`from-cyan-400 to-blue-500` etc.) + the cyan `boxShadow` ring. New avatar: a soft white gradient bubble (`linear-gradient(135deg, rgba(255,255,255,0.92), rgba(255,255,255,0.55))` with inset highlight + soft drop shadow — same Material 3 language as the brand `LogoMark` in `app-shell.tsx`) holding the agent icon in `text-black/70`. A small per-agent accent dot (blue/purple/mint/orange/red — matching each agent's identity) sits at the bottom-right corner of the avatar, ring-2 against the dark background. Sizes: sm/md/lg.
- **AgentCard** — uses `GlassCard` directly (was `cyber-frame` motion wrapper). Active state: `glass-active` class (was `border-cyan-400/50 bg-cyan-500/[0.06]`). "active" indicator dot now `text-accent-blue` with a real `status-dot` (was accent-cyan with `pulse-dot`). Card content kept: avatar, name, role, StatusDot + status, lastAction line (with honest fallback "Standing by — ready to act on your signal." when empty), and a bottom row showing tasksToday (Activity icon accent-blue) + threatsMitigated (ShieldCheck icon accent-mint). Borders softened to `border-white/[0.06]`.
- **AgentDetailPanel** — GlassCard (lg:col-span-1). Hero: lg AvatarBubble + name + StatusDot + role. Description (text-sm leading-relaxed). 3-stat grid: Tasks today (accent-blue), Threats mitigated (accent-mint), Uptime (accent-purple). Recent actions list with mono timestamps in `text-muted-foreground/60` (was neon-tinted). "Recent actions" header pairs with a mint `status-dot` "live" indicator. Autopilot toggle at bottom: Sparkles icon (accent-purple when on, muted when off) + label + description + shadcn Switch.
- **Console header** — soft `border-white/[0.06]` divider (was `border-white/5`). Avatar + name + StatusDot + "encrypted channel" caption. Right cluster: Cpu (accent-blue) "ctx 128k" + Zap (accent-orange) "autopilot" — accents used very sparingly here.
- **Chat messages** — fully rewritten visual hierarchy:
  - **System**: centered muted pill (`bg-white/[0.03] ring-white/[0.05]`), no mono, no `//` hacker syntax. Copy reads as a normal sentence ("Secure channel established with Aegis · Threat Hunter. Persona locked. Telemetry live.").
  - **User**: right-aligned `glass-active` bubble (white@12% per the design contract) + `rounded-br-md` asymmetric corner + soft "You" avatar (white gradient ring). Text in `text-foreground` (was `text-cyan-50`). Timestamp `text-muted-foreground` tabular-nums.
  - **Agent**: left-aligned avatar + `bg-white/[0.04] ring-white/[0.06]` bubble with `rounded-bl-md` asymmetric corner. Text in `text-foreground`. Caption: "{agentName} · {time}" in `text-muted-foreground/70`.
  - **Action chips**: minimal glass pills (`bg-white/[0.04] ring-white/[0.06] hover:bg-white/[0.08]`) with a tiny per-type accent dot (block-ip/quarantine → red, patch/alert/rotate-secret → orange, open-ticket → blue) + the action icon in `text-muted-foreground` + label. Was: per-type neon-bordered fuchsia/amber/violet/cyan pills. Now reads as "premium AI assistant action affordances".
- **Typing indicator** — removed `cursor-blink` next to "{agent.name} is thinking". Three soft dots animate (opacity 0.3→0.9→0.3, y 0→-2→0) in `bg-white/60` (was `bg-cyan-300`). Timing uses the design-contract ease `[0.16, 1, 0.3, 1]`. Reads as Apple Siri meets SOC.
- **Suggested prompts** — minimal glass pills (`bg-white/[0.04] ring-white/[0.06] hover:bg-white/[0.08] hover:text-foreground`), no cyan, no mono uppercase. Were: cyan-bordered mono pills.
- **Input row** — clean glass Input (border `white/[0.08]`, bg `white/[0.03]`) + `GlassButton variant="primary"` Send (was: cyan→fuchsia gradient button with neon ring). `h-10 px-3` sizing, sr-only label kept.

## Verification

- **Lint**: `bun run lint` → exit 0, zero errors/warnings.
- **TypeScript**: `bunx tsc --noEmit` reports zero errors in any of the three touched files. One initial error (`Icon strokeWidth` prop on a `React.ComponentType<{ className?: string }>`-typed icon registry) was fixed by dropping the prop — the avatar icon already reads cleanly at `text-black/70` without a custom stroke weight.
- **dev.log**: skimmed the most recent ~60 lines; zero compile errors, zero runtime errors. Threat-ticker polling + IP blocklist queries are running cleanly. Modules compile under 300ms.
- **Design audit**: grepped each file to confirm `accent-cyan`, `accent-magenta`, `accent-emerald`, `accent-violet`, `accent-amber`, `text-glow-*`, `cyber-frame`, `cyber-grid`, `scanline`, `cursor-blink`, `pulse-dot`, `from-fuchsia-500`, `from-cyan-500`, `from-emerald-400`, `from-amber-400`, `from-red-400` are all absent. Only the new accent system (`text-accent-blue/purple/mint/orange/red`) + standard tailwind white/gray opacity tints + the documented `.glass*` / `.status-dot` / `.shimmer` classes from globals.css remain.

## Stage Summary

### Files modified
- `src/components/sentinelos/modules/security-sdk.tsx` — full visual rewrite (~310 LOC, was ~365). Removed `accent-cyan/magenta/emerald/amber` syntax highlighting, `cyber-frame` install hero, `cursor-blink`, `pulse-dot`, neon radar chart fill. Now: clean glass install terminal, 12 monochrome-with-sparing-accent feature cards, dark-inner-surface config generator with subtle framer-motion flash, framework tabs with ghost copy buttons, monochrome white radar chart.
- `src/components/sentinelos/modules/secret-detection.tsx` — full visual rewrite (~665 LOC, was ~697). Removed `cyber-frame` scan button, `from-fuchsia-500 to-cyan-500` gradient buttons, `accent-cyan/violet/amber/emerald/magenta/red`, `scanline`, `cursor-blink`, neon provider-breakdown gradient. Now: GlassButton primary scan CTA, 3 StatTiles with blue/red/mint accents, dark-inner-surface textarea with accent-blue focus ring, .shimmer loading state, mint-tinted severity rows, honest "value masked at source" note, accent-blue PolicyToggle, monochrome provider bars.
- `src/components/sentinelos/modules/security-agents.tsx` — full visual rewrite (~815 LOC, was ~817). Removed `cyber-frame` AgentCard wrapper, neon agent.avatar gradients, `bg-cyan-300` typing dots, `cursor-blink`, per-action-type neon pill borders (fuchsia/amber/violet/cyan), cyan user message bubbles, cyan-to-fuchsia send button, cyan suggested-prompt pills. Now: white-gradient AvatarBubble with per-agent accent identity dot, GlassCard+glass-active AgentCard, glass-active user bubbles, `bg-white/[0.04]` agent bubbles, minimal glass action chips with a tiny per-type accent dot, soft white typing dots with the design-contract ease curve, GlassButton primary Send, monochrome suggested-prompt pills.

### Key design decisions
- **Avatar identity via accent dot, not neon gradient.** Each agent keeps its color identity (Aegis=blue, Forge=purple, Sonar=mint, Veritas=orange, Sentinel=red) but it's now expressed as a small 2.5–3.5px dot at the bottom-right of a soft white avatar bubble — not as the avatar fill. The bubble itself uses the same `linear-gradient(135deg, rgba(255,255,255,0.92), rgba(255,255,255,0.55))` + inset highlight + soft shadow language as the brand `LogoMark` in `app-shell.tsx`, so the whole product reads as one cohesive Liquid Glass system.
- **Action chips collapsed to one visual style.** Was: 6 different neon-bordered color variants per action type. Now: one minimal glass pill style (`bg-white/[0.04] ring-white/[0.06]`) with a single tiny per-type accent dot (red for blocking, orange for fixing/alerting, blue for ticketing). Color is never the only signal — the action icon + label carry the meaning; the dot is just a subtle scanning aid.
- **Syntax highlighting uses the new accent ramp only.** Strings → mint, booleans → orange, keys → blue. No more `accent-cyan`/`accent-emerald`/`accent-amber` rainbow. The config reads as a single elegant Liquid Glass code surface.
- **Radar chart is monochrome.** The 12 protection categories are shown as a single white translucent radar shape. No neon cyan fill, no `#22e3ff` stroke. This is the most "Apple developer docs" surface in the SDK module.
- **All real data logic preserved.** Every fetch, every coercion, every optimistic update, every toast, every honest empty state, every "Active when the SDK is installed in your app" disclaimer, every "value is masked at the source" note, every degraded-channel fallback — untouched. Only the presentation layer changed.
- **No new dependencies.** Still just shadcn primitives + framer-motion + recharts + lucide + the shared Liquid Glass primitives.
- **Accessibility preserved.** All `aria-label`s kept (eye toggle, send button, agent cards, suggested prompts, code-to-scan textarea, file-name input, agent-chat-input). `role="log"` + `aria-live="polite"` on the chat message list. `aria-pressed` on agent cards. shadcn Tooltip / Switch / Tabs / Input / Textarea primitives (already a11y). Color is never the only signal — every severity has an icon, every action has a label, every status has a StatusDot + text.

### Quality bar hit
"Apple built a cybersecurity OS." Premium, soft, elegant — three modules now read as one cohesive Liquid Glass system alongside the redesigned app-shell. No neon, no scanlines, no hacker terminal. 90% monochromatic with sparing accent use. Real translucency, breathing spaces, organic curves, spring physics.
