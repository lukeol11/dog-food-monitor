export function createPrismaStub() {
  return {
    // A real SQL Prisma client rejects the Mongo ping like this, so Terminus falls back to SELECT 1
    $runCommandRaw: vi.fn().mockRejectedValue(new Error('Use the mongodb provider')),
    $queryRawUnsafe: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    $disconnect: vi.fn().mockResolvedValue(undefined),
  }
}
