import type { TractiveAccount } from '../../src/generated/prisma/client.js'

type Where = { where: { userId: string } }

export function createPrismaStub() {
  const tractiveAccounts = new Map<string, TractiveAccount>()
  const save = (userId: string, row: TractiveAccount) => {
    tractiveAccounts.set(userId, row)
    return Promise.resolve(row)
  }

  return {
    // A real SQL Prisma client rejects the Mongo ping like this, so Terminus falls back to SELECT 1
    $runCommandRaw: vi.fn().mockRejectedValue(new Error('Use the mongodb provider')),
    $queryRawUnsafe: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    $disconnect: vi.fn().mockResolvedValue(undefined),
    user: {
      findUnique: vi.fn(),
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn(),
      update: vi.fn(),
    },
    tractiveAccounts,
    weatherReading: { create: vi.fn().mockResolvedValue({}) },
    trackerPosition: {
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    petHealth: {
      upsert: vi.fn().mockResolvedValue({}),
      findMany: vi.fn().mockResolvedValue([]),
    },
    tractiveAccount: {
      findUnique: vi.fn(({ where }: Where) =>
        Promise.resolve(tractiveAccounts.get(where.userId) ?? null),
      ),
      upsert: vi.fn(
        ({ where, create, update }: Where & { create: TractiveAccount; update: object }) => {
          const existing = tractiveAccounts.get(where.userId)
          return save(where.userId, existing ? { ...existing, ...update } : create)
        },
      ),
      updateMany: vi.fn(
        ({ where, data }: { where: { userId: string; email: string }; data: object }) => {
          const existing = tractiveAccounts.get(where.userId)
          if (existing?.email !== where.email) return Promise.resolve({ count: 0 })
          tractiveAccounts.set(where.userId, { ...existing, ...data })
          return Promise.resolve({ count: 1 })
        },
      ),
      deleteMany: vi.fn(({ where }: Where) =>
        Promise.resolve({ count: Number(tractiveAccounts.delete(where.userId)) }),
      ),
    },
  }
}
