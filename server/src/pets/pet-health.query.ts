import type { Prisma } from '../generated/prisma/client.js'

export const withSegments = {
  include: { stateSegments: { orderBy: { startOffsetSeconds: 'asc' } } },
} satisfies Prisma.PetHealthDefaultArgs

export type PetHealthWithSegments = Prisma.PetHealthGetPayload<typeof withSegments>
