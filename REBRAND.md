# AmolOS Branding Migration Report

**Date:** 2025-07-01
**Scope:** Rename product branding from "SentinelOS" → "AmolOS" across all user-facing text, metadata, SEO, copywriting, and documentation.
**Constraint:** No changes to logo, icons, color palette, layout, UI components, functionality, APIs, architecture, database models, or business logic.

---

## 1. Branding Changes Completed

### Replacements Applied
| Pattern | Replacement | Scope |
|---|---|---|
| `SentinelOS` | `AmolOS` | All user-facing text, comments, metadata, agent prompts, copy |
| `sentinelos` (user-facing copy only) | `amolos` | npm install commands, package names in SDK samples, terminal prompts, download filenames, CSV export filename |
| Split brand `Sentinel<span>OS</span>` | `Amol<span>OS</span>` | Nav brand, sidebar brand, boot overlay brand |
| DB display names | `AmolOS` / `AmolOS Console` | Live tenant + project rows (slugs preserved) |

### Categories Updated
- ✅ **Browser title & metadata** — `layout.tsx`: `<title>`, meta description, keywords, author, OpenGraph (title/siteName), Twitter card
- ✅ **Hero content** — `landing-hero.tsx`: hero headline context, terminal demo (`npm install amolos`, `import { sentinel } from 'amolos'`), terminal window title (`amolos — console`), live stats labels
- ✅ **Navigation & sidebar** — `app-shell.tsx`: sidebar brand "AmolOS", footer brand "AmolOS"
- ✅ **Loading screens** — `boot-sequence.tsx`: "Initializing AmolOS kernel", "AmolOS ready", boot overlay brand
- ✅ **Dashboard titles & descriptions** — all 8 module `SectionHeader` descriptions now reference "AmolOS"
- ✅ **Empty states** — `threat-intel.tsx`: "AmolOS is actively protecting…"; `secret-detection.tsx`: "AmolOS regex engine…"; `pentest.tsx`: "AmolOS runs these attack vectors…"
- ✅ **Notifications & reports** — download filenames: `amolos-pentest-*.json`, `amolos-{framework}-report-*.json`, `amolos-audit.csv`; pentest terminal prompts `exploit_agent@amolos`; AI reviewer terminal `amolos@review`
- ✅ **Agent prompts** — `agents/chat/route.ts`: all 5 agent personas updated ("You are Aegis, AmolOS's Threat Hunter", etc.)
- ✅ **API copy & messages** — block messages ("blocked by AmolOS IP blocklist"), pentest report copy ("blocked by AmolOS"), secret scan notes, SDK config API (`package: "amolos"`, `install: "npm install amolos"`)
- ✅ **SDK code samples** — `sdk-config.ts`: all framework snippets now `from 'amolos'` (package name changed; `sentinel` function name preserved as SDK API)
- ✅ **Documentation** — `AUDIT.md`, `DESIGN.md` headers/body, `worklog.md` entries
- ✅ **Database (live)** — tenant name → "AmolOS", project name → "AmolOS Console", owner email → `owner@amolos.dev` (slugs preserved as lookup keys)
- ✅ **CSS comments** — `globals.css`: "Amol Cyberpunk Theme", "Amol accent ramp"

---

## 2. Modified Files (35 files)

### App core & metadata
| File | Change |
|---|---|
| `src/app/layout.tsx` | Title, description, keywords, author, OG, Twitter → AmolOS |
| `src/app/page.tsx` | Comment → AmolOS |
| `src/app/globals.css` | Theme comment, accent ramp comment → Amol |

### Shell & landing
| File | Change |
|---|---|
| `src/components/sentinelos/app-shell.tsx` | Sidebar brand, footer brand, block-message copy → AmolOS |
| `src/components/sentinelos/landing-hero.tsx` | Nav brand, hero copy, terminal demo, window title → AmolOS/amolos |
| `src/components/sentinelos/boot-sequence.tsx` | Boot lines, overlay brand → AmolOS |
| `src/components/sentinelos/three-background.tsx` | Comment → AmolOS |

### Modules (8 files)
| File | Change |
|---|---|
| `src/components/sentinelos/modules/dashboard-overview.tsx` | Copy/comments → AmolOS |
| `src/components/sentinelos/modules/security-sdk.tsx` | Install command, terminal title → amolos |
| `src/components/sentinelos/modules/ai-reviewer.tsx` | Description, terminal prompt `amolos@review` → AmolOS/amolos |
| `src/components/sentinelos/modules/threat-intel.tsx` | Empty states, descriptions → AmolOS |
| `src/components/sentinelos/modules/pentest.tsx` | Target label, terminal copy, download filename, prompt → AmolOS/amolos |
| `src/components/sentinelos/modules/secret-detection.tsx` | Descriptions, empty-state notes → AmolOS |
| `src/components/sentinelos/modules/security-agents.tsx` | Copy → AmolOS |
| `src/components/sentinelos/modules/enterprise.tsx` | Description, report source, download filename → AmolOS/amolos |

### Lib / engine
| File | Change |
|---|---|
| `src/lib/sentinelos/data.ts` | Header comment → AmolOS |
| `src/lib/sentinelos/types.ts` | Header comment → AmolOS |
| `src/lib/sentinelos/repo.ts` | Header comment → AmolOS |
| `src/lib/sentinelos/sdk-config.ts` | SDK code samples: package `from 'amolos'`, header comment |
| `src/lib/sentinelos/DESIGN.md` | Title → AmolOS |
| `src/lib/sentinelos/engine/index.ts` | Comments, summary copy → AmolOS |
| `src/lib/sentinelos/engine/headers.ts` | Comment → AmolOS |
| `src/lib/sentinelos/engine/request-rules.ts` | Comment → AmolOS |

### API routes
| File | Change |
|---|---|
| `src/app/api/agents/chat/route.ts` | 5 agent persona prompts → "AmolOS's …" |
| `src/app/api/security/review/route.ts` | LLM system prompt → "You are AmolOS…" |
| `src/app/api/pentest/run/route.ts` | Default target, report copy, block messages, LLM prompt, self-test UA → AmolOS/amolos |
| `src/app/api/secrets/scan/route.ts` | Empty-state note → AmolOS |
| `src/app/api/sdk/config/route.ts` | `package: "amolos"`, `install: "npm install amolos"` |
| `src/app/api/sdk/report/route.ts` | Comment → amolos |
| `src/app/api/enterprise/audit/route.ts` | CSV filename → `amolos-audit.csv` |
| `src/app/api/threats/map/route.ts` | Comment → AmolOS |

### Proxy
| File | Change |
|---|---|
| `src/proxy.ts` | Comments, block messages → AmolOS |

### Database & docs
| File | Change |
|---|---|
| `prisma/schema.prisma` | Header comment → AmolOS |
| `prisma/seed.ts` | Display names → AmolOS/AmolOS Console; email → owner@amolos.dev (slugs preserved) |
| `db/custom.db` | Live rows: tenant name, project name, owner email updated |
| `AUDIT.md` | All product-name references → AmolOS |
| `worklog.md` | All product-name references → AmolOS |

---

## 3. Remaining References (Intentional — Internal Code Identifiers)

The following `sentinelos` / `Sentinel` references are **intentionally preserved** because they are internal code identifiers, API contracts, database lookup keys, or agent character names — exactly the "architecture, APIs, database models, business logic" the task scoped as **do not change**.

### Code identifiers (architecture)
| Reference | Location | Reason |
|---|---|---|
| `useSentinel` | store hook imported across 8 files | Zustand store hook — code identifier |
| `SentinelState` | `store.ts:6` | TypeScript interface — code identifier |
| `SENTINELOS_HEADERS` | `engine/headers.ts`, `proxy.ts` | Exported constant — code identifier |
| `@/lib/sentinelos/*` import paths | ~40 import statements | Module path architecture |
| `@/components/sentinelos/*` import paths | ~15 import statements | Module path architecture |
| `src/lib/sentinelos/` directory | filesystem | Directory structure (architecture) |
| `src/components/sentinelos/` directory | filesystem | Directory structure (architecture) |

### API contracts
| Reference | Location | Reason |
|---|---|---|
| `x-sentinelos` HTTP header | `engine/headers.ts:111`, set by `proxy.ts` | Response header API contract |
| `x-sentinelos-inspected` HTTP header | `proxy.ts:107` | Response header API contract |
| `http://sentinelos.local` | `engine/request-rules.ts:33` | Internal URL base for URL parsing logic |
| `sentinel` SDK function name | `sdk-config.ts`, `landing-hero.tsx` samples | SDK public API (`sentinel.config()`, `sentinel(app)`) — package renamed to `amolos`, function preserved |

### Database lookup keys (business logic)
| Reference | Location | Reason |
|---|---|---|
| `sentinelos` (tenant slug) | `prisma/seed.ts`, `repo.ts` lookups | DB unique slug — `findUnique` lookup key; changing breaks running queries |
| `sentinelos-console` (project slug) | `prisma/seed.ts`, `repo.ts`, 3 route handlers | DB unique slug — `findUnique` lookup key in `getInternalProjectId()` |

### Internal logging
| Reference | Location | Reason |
|---|---|---|
| `[sentinelos]` log prefix | `repo.ts:40,170` | `console.error` prefix — internal dev logging |

### Agent character name (NOT the product brand)
| Reference | Location | Reason |
|---|---|---|
| `"Sentinel"` (agent name) | `data.ts:65` | The Incident Response agent's persona name (alongside Aegis, Forge, Sonar, Veritas) — a character identity, not the "SentinelOS" product brand |
| `"You are Sentinel, AmolOS's…"` | `agents/chat/route.ts:20` | Agent persona prompt |
| `"Sentinel standing by…"` | `security-agents.tsx:142` | Agent greeting |
| `"…Veritas, Sentinel"` | `boot-sequence.tsx:12` | Agent roster line |

> **Note on the "Sentinel" agent:** The incident-response agent is named "Sentinel" — a distinct character name, not the product brand "SentinelOS". Per the task scope (replace `SentinelOS → AmolOS`), this character name was left unchanged. If desired, it can be renamed separately as an agent persona decision.

---

## 4. Verification

- **ESLint:** `bun run lint` → 0 errors, 0 warnings ✅
- **Mixed-case `SentinelOS` in source:** 0 remaining ✅
- **Server-rendered HTML:** 17 "AmolOS", 0 "SentinelOS" ✅
- **Browser (Agent Browser):**
  - Landing page: `hasSentinelOS: false`, `amolCount: 12`, title "AmolOS — The Operating System for Application Security", nav brand "AmolOS" ✅
  - Console: `hasSentinelOS: false`, `amolCount: 9`, sidebar brand "AmolOS", footer "AmolOS" ✅
  - Zero runtime errors ✅
- **Database (live):** tenant "AmolOS", project "AmolOS Console", owner `owner@amolos.dev` ✅
- **Dev server:** restarted with fresh `.next` cache to clear stale Turbopack chunks ✅

---

## 5. What Was NOT Changed (per task constraints)

- ❌ Logo / brand icon (`LogoMark` component) — untouched
- ❌ Favicon — untouched
- ❌ Color palette / CSS variables — untouched
- ❌ Layout / UI components / shadcn primitives — untouched
- ❌ Functionality / business logic / API behavior — untouched
- ❌ Database schema (Prisma models) — untouched
- ❌ HTTP header contracts (`x-sentinelos*`) — untouched
- ❌ Internal code identifiers (`useSentinel`, `SentinelState`, `SENTINELOS_HEADERS`) — untouched
- ❌ Directory structure (`src/lib/sentinelos/`, `src/components/sentinelos/`) — untouched
- ❌ SDK function name `sentinel()` (API) — untouched (only the package name `sentinelos` → `amolos` in copy)
- ❌ Agent character names (Aegis, Forge, Sonar, Veritas, Sentinel) — untouched

---

**Result:** The product is now fully branded **AmolOS** — "The Operating System for Application Security" — across all user-facing surfaces, with zero impact on functionality, architecture, or APIs.
