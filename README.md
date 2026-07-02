# AmolOS

The Operating System for Application Security.

## Quick Start

```bash
bun install
bun run db:push     # create the SQLite database + schema
bun run prisma/seed.ts  # seed reference data (roles, permissions, default org)
bun run dev          # start the dev server on http://localhost:3000
```

## Database

AmolOS uses **Prisma** with **SQLite** for local development (zero-config) and
supports **PostgreSQL** for production via the `DATABASE_URL` environment variable.

### Local development (SQLite, default)

The `.env` file contains:
```
DATABASE_URL=file:/home/z/my-project/db/custom.db
```

No changes needed — `bun run db:push` creates the schema.

### Production (PostgreSQL)

1. Set `DATABASE_URL` to your Postgres connection string:
   ```
   DATABASE_URL=postgresql://user:password@host:5432/amolos?schema=public
   ```
2. In `prisma/schema.prisma`, change the datasource provider:
   ```prisma
   datasource db {
     provider = "postgresql"   // was "sqlite"
     url      = env("DATABASE_URL")
   }
   ```
3. Run `bun run db:push` (or `bun run db:migrate` for production migrations).

> **Note:** SQLite doesn't support some Postgres features (e.g., native enums,
> array columns). The schema uses `String` for all enum-like fields to stay
> portable across both providers.

## Testing

```bash
bun test               # run the engine test suite
bun run lint           # ESLint
```

The engine test suite (`src/lib/sentinelos/engine/__tests__/`) covers every
detector with positive + negative cases, including regression tests for
previously-missed vulnerabilities.

## Architecture

- **Framework:** Next.js 16 (App Router) + TypeScript
- **Database:** Prisma (SQLite dev / Postgres prod)
- **Auth:** NextAuth v4 (GitHub + Google OAuth) + dev-login fallback (dev only)
- **Security engine:** `src/lib/sentinelos/engine/` — deterministic static analysis
  (regex + AST taint-flow) + secret detection + dependency advisory matching
- **Runtime protection:** `src/proxy.ts` — real middleware enforcing security
  headers, rate limiting, and request inspection on every request

See `AUDIT.md`, `PHASE3.md`, and `PHASE4.md` for the full architecture docs.
