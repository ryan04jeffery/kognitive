import type { Announcement, CreateAnnouncement } from '@auction-house/shared'
import type { ScopedDb } from '../../db/scoped'
import type { Prisma } from '../../generated/prisma/client'
import { toUserRef } from '../users/users.serialize'

const include = { author: true } as const
type Row = Prisma.AnnouncementGetPayload<{ include: typeof include }>

const toAnnouncement = (a: Row): Announcement => ({
  id: a.id,
  title: a.title,
  body: a.body,
  createdAt: a.createdAt.toISOString(),
  author: toUserRef(a.author),
})

export async function listAnnouncements(db: ScopedDb, limit = 20) {
  const rows = await db.announcement.findMany({
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit,
    include,
  })
  return rows.map(toAnnouncement)
}

export async function createAnnouncement(
  db: ScopedDb,
  authorId: string,
  input: CreateAnnouncement,
) {
  const row = await db.announcement.create({
    data: { sandboxId: db.$sandboxId, authorId, ...input },
    include,
  })
  return toAnnouncement(row)
}
