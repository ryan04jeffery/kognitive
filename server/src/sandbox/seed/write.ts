import type { ScopedDb } from '../../db/scoped'
import type { SeedData } from './generate'

/**
 * Persists generated seed data through the scoped client, in dependency order.
 *
 * Going through the scoped client (rather than the base client) means seeded rows get the same
 * guarantees as every other write: they cannot land in another sandbox, and optional references
 * are verified. Each table is written with a single multi-row insert.
 */
export async function writeSeedData(db: ScopedDb, data: SeedData) {
  const insert = async <T>(rows: T[], createMany: (args: { data: T[] }) => Promise<unknown>) => {
    if (rows.length > 0) await createMany({ data: rows })
  }

  await insert(data.teams, (a) => db.team.createMany(a))
  await insert(data.users, (a) => db.user.createMany(a))
  await insert(data.auctions, (a) => db.auction.createMany(a))
  await insert(data.bids, (a) => db.bid.createMany(a))
  await insert(data.ledgerEntries, (a) => db.ledgerEntry.createMany(a))
  await insert(data.orders, (a) => db.order.createMany(a))
  await insert(data.reviews, (a) => db.review.createMany(a))
  await insert(data.favourites, (a) => db.favourite.createMany(a))
  await insert(data.wishlistItems, (a) => db.wishlistItem.createMany(a))
  await insert(data.chatMessages, (a) => db.chatMessage.createMany(a))
  await insert(data.announcements, (a) => db.announcement.createMany(a))
}
