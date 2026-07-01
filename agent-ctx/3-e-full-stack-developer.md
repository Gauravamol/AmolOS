# Task 3-e — AI Security Agents module

**Agent:** full-stack-developer
**Scope:** Build the `SecurityAgents` module + chat & status API routes for SentinelOS.

## Files produced
- `src/components/sentinelos/modules/security-agents.tsx` — full module (agent fleet + chat console)
- `src/app/api/agents/chat/route.ts` — POST chat endpoint with z-ai-web-dev-sdk + persona system prompts + in-character fallbacks
- `src/app/api/agents/status/route.ts` — GET endpoint returning AGENTS with jittered live stats

## Design contract consumed (do NOT redefine)
- Types: `SecurityAgent`, `AgentMessage`, `AgentAction`, `AgentId` from `src/lib/sentinelos/types.ts`
- Data: `AGENTS` from `src/lib/sentinelos/data.ts`
- Shared UI: `StatusDot`, `Pill`, `SectionHeader`, `GlassCard` from `src/components/sentinelos/shared.tsx`
- Store: `useSentinel` — `activeAgent`, `setActiveAgent` from `src/lib/sentinelos/store.ts`

## Module structure
1. **SectionHeader** — kicker `AGENTS // AUTONOMOUS DEFENSE`, title, description, action `<Pill tone="emerald">5 agents online</Pill>`
2. **Agent fleet row** — 5 cards (`AGENTS` data) in a responsive grid (2/3/5 cols). Each card:
   - Gradient avatar circle (using `agent.avatar` class) with the agent's lucide icon
   - Name, role, `StatusDot` + status text
   - Last action (`line-clamp-2`, mono, small)
   - `tasksToday` + `threatsMitigated` stat row
   - Active agent card highlighted with `cyber-frame` glow + cyan ring
   - Click → `setActiveAgent(id)` + smooth scroll to console + focus input
3. **Agent console** (two-pane, `lg:grid-cols-[340px_1fr]`):
   - **LEFT** `AgentDetailPanel`: large avatar, name, role, full description, status, stats (tasks today, threats mitigated, uptime), recent-actions mini-feed (4 timestamped entries per agent), and an Autopilot `Switch` toggle (per-agent state).
   - **RIGHT** chat console:
     - Console header (avatar, name, status, ctx/autopilot meta)
     - Scrollable message area (`max-h-[480px] overflow-y-auto scrollbar-thin`, `role="log"` aria-live)
     - System messages centered (muted pill), agent messages left (gradient bubble + avatar + optional action chips), user messages right (cyan bubble + "DS" avatar)
     - Action chips per agent message — color-coded by type (block-ip / patch / quarantine / rotate-secret / open-ticket / alert). Click → sonner toast "Action queued: …" + appended system confirmation message.
     - Suggested prompts row (3 per agent, click-to-send)
     - Input + Send button (Enter to send, Shift+Enter for newline, disabled while sending or empty)
   - **Typing indicator**: three bouncing dots in a small bubble + "Aegis is thinking" label with `cursor-blink`

## State management
- Per-agent conversation history kept in `Record<AgentId, AgentMessage[]>` so switching agents preserves context (seeded lazily on mount).
- Per-agent Autopilot toggles kept in `Record<AgentId, boolean>`.
- `sending` state controls the typing indicator + input/send disabled state.
- Auto-scroll to bottom on new messages / typing via `useEffect` + ref.

## API: `/api/agents/chat` (POST)
- Body: `{ agentId: AgentId, message: string, history: AgentMessage[] }`
- Persona system prompts per `AgentId` (Aegis/Forge/Sonar/Veritas/Sentinel) — instruct in-character, concise, "never mention you are an LLM".
- Builds OpenAI-compatible message list: persona as `system`, prior history (skip `system` role, map `user`→`user` and `agent`→`assistant`), then new user message.
- Calls `zai.chat.completions.create({ messages, thinking: { type: "disabled" } })`.
- Defensive content extraction: tries `choices[0].message.content`, then `message.content`, then `content`, then string.
- Action extraction: regex-scan reply for IP-block / patch / upgrade / quarantine / rotate / ticket patterns; attach up to 3 deduped `AgentAction[]` to the response.
- Returns `{ content, actions? }`.
- Fallback: on any SDK error, returns a deterministic (message-length-mod) in-character canned reply from a per-agent pool of 3 variants — never 500, never empty, never exposes the raw error.

## API: `/api/agents/status` (GET)
- Returns `{ ok, ts, agents }` where `agents` is `AGENTS` mapped with `tasksToday` jittered ±2..3 and `threatsMitigated` jittered ±1..2 (clamped ≥0).
- Wrapped in try/catch; on failure returns the canonical AGENTS with `ok:false` (still 200 so UI never breaks).

## Quality / a11y / responsive
- TS strict, no indigo/blue, forced dark.
- All interactive elements keyboard-reachable; `aria-label` on icon-only buttons, `aria-pressed` on agent cards, `aria-live="polite"` on the chat log, `sr-only` `<label>` for the input.
- Chat console stacks vertically on mobile (`lg:grid-cols-[340px_1fr]`); agent fleet uses 2/3/5-col responsive grid.
- `framer-motion` for entrance + typing + message reveal. `lucide-react` icons. `sonner` toasts.
- Module renders inside the existing `<main>`; no page-level footer (handled by app shell).

## Lint status
- `bun run lint` is clean for the three new files.
- One pre-existing lint error in `src/components/sentinelos/command-palette.tsx` is unrelated to this task and was left untouched.

## Dev server
- `dev.log` shows clean 200s for `/` with no compile errors after the module was added.
