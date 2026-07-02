import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

// In dev mode the cached PrismaClient may be stale if the schema was just
// regenerated (new models added). Detect that and drop the cache so the next
// access re-instantiates from the freshly generated client.
if (process.env.NODE_ENV !== 'production' && globalForPrisma.prisma) {
  const cached = globalForPrisma.prisma as unknown as { gitHubAppInstallation?: unknown }
  if (!cached.gitHubAppInstallation) {
    // Schema gained Phase 4 models — discard the old client.
    globalForPrisma.prisma = undefined
  }
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ['query'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db