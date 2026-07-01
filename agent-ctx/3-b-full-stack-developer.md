# Task 3-b — AI Security Reviewer

**Agent:** full-stack-developer
**Module:** `src/components/sentinelos/modules/ai-reviewer.tsx` + `src/app/api/security/review/route.ts`

## What was built

### 1. API route — `src/app/api/security/review/route.ts`
- POST handler accepting `{ code: string, language: string }`.
- Calls `ZAI.create()` → `zai.chat.completions.create({ messages, thinking:{type:'disabled'} })` with the
  mandated system prompt (SentinelOS elite security reviewer).
- Defensive JSON extraction: strips markdown fences, slices between first `{` and last `}`, then
  `coerceResult()` validates categories/severities against the union types from `types.ts` and
  clamps riskScore (0-100) / confidence (0-100).
- **Fallback path:** `simulateReview()` uses simple regex heuristics to detect SQLi (string concat
  near SQL keywords), XSS (`innerHTML`, `dangerouslySetInnerHTML`, `document.write`), SSRF
  (user-controlled URL passed to fetch/axios/got/request), RCE (`eval`, `new Function`, `exec`),
  CSRF (state-changing route without `csrf`/`sameSite` markers), secret leaks (AKIA / ghp_ / sk- /
  sk_live_ / `-----BEGIN PRIVATE KEY-----` / `[REDACTED:*]` masked-value markers / hardcoded
  password & api_key assignments), weak crypto (MD5/SHA1), insecure deps (lodash), and emits an
  info-level fallback if nothing matches so the UI is never empty.
- Returns 400 on empty code, 500 only on truly catastrophic errors. **SDK errors are swallowed** —
  client never sees raw SDK error messages.

### 2. UI module — `src/components/sentinelos/modules/ai-reviewer.tsx`
- `AiReviewer` client component, exported by name (consumed by `src/app/page.tsx`).
- **SectionHeader** with kicker `AI // SECURITY REVIEW`, title, description, and a language
  `Select` (TypeScript/JavaScript/Python/Go) + "Sample vulnerable code" button.
- **Two-column layout (lg):**
  - **LEFT (editor):** `GlassCard` containing a toolbar (language badge, line/char count, Clear
    button), a `Textarea` styled as a dark code editor (`font-mono`, `bg-black/40`, cyan-tinted
    text), pre-filled with a vulnerable TypeScript snippet on mount. Below: a `cyber-frame`
    gradient "Analyze with AI" button with an overlaid `scanline` shimmer when loading.
  - **RIGHT (results):** `AnimatePresence` switches between EmptyState (icon + "Awaiting
    analysis" + capability pills), LoadingState (scanline + animated terminal log with the 9 scan
    steps revealed sequentially + skeleton finding cards), and the result view.
- **Result view:** `ScoreGauge` (inverted so 100-riskScore renders as security posture) + language
  pill + risk pill + findings count + applied-fixes count + summary paragraph. Findings list with
  staggered entrance (framer-motion), each finding row has: `SeverityBadge`, category `Pill`,
  rule name, clickable line-number badge (toast on click), message, optional red-tinted snippet
  box, `ConfidenceMeter` (animated bar + tabular %), copy-snippet button, and "Apply auto-fix"
  button.
- **Diff view:** When a fix is applied, an animated panel reveals with `-` red removed lines (the
  original snippet) and `+` green added lines (the autofix). Copy-fix button included.
- **Generate Pull Request** button (disabled until ≥1 fix applied). On click: sonner `toast`
  announces PR creation, an `PRSummaryCard` renders below with PR number, branch name, +/- line
  stats, risk-reduction math, and per-finding checklist.
- **Recent scans strip:** 4 faux past scans as clickable cards with file name, risk score (color-
  coded), findings count, timestamp.
- State: `code`, `language`, `loading`, `result`, `appliedFixes` (`Set<string>`), `scanStep`,
  `prCreated`. Uses `fetch('/api/security/review', …)`.
- Animations: framer-motion entrance + stagger, scanline shimmer, button hover glow, AnimatePresence
  for state transitions, layout animation on finding rows.
- Accessibility: `aria-label` on icon-only buttons and the textarea; keyboard-reachable shadcn
  primitives; severity is signaled by both color AND icon+text per the design contract.

## Key decisions
- **Inverted score gauge:** `ScoreGauge` is a "higher is better" component from `shared.tsx`, so
  the right panel passes `100 - riskScore` (security posture) rather than risk directly. The risk
  number is still shown numerically via a separate Pill so the user always sees both.
- **Robust LLM fallback:** the SDK call is wrapped in two layers of try/catch + a `coerceResult`
  validator; any malformed/empty model output falls through to the heuristic simulator. Tested
  both paths: LLM returns rich findings for TS and Python samples; heuristics reliably fire on
  the masked `[REDACTED:*]` markers that the sandbox applies to known secret patterns.
- **No client-side SDK exposure:** z-ai-web-dev-sdk is only imported in the route.ts server file.
- **No new dependencies:** uses only existing shadcn/ui, framer-motion, lucide-react, sonner.

## Tests run
- `bun run lint` — 0 errors on touched files (2 pre-existing errors in other modules untouched).
- `npx tsc --noEmit` — 0 errors on touched files.
- Live curl to `/api/security/review` returned well-formed `CodeReviewResult` JSON for both TS and
  Python payloads, including critical SQLi/RCE/XSS/secret-leak findings and proper auto-fix
  snippets.
- Dev log shows clean compilation, no warnings on the new module.
