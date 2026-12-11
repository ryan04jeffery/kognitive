import type { Analytics } from '@auction-house/shared'
import type { ScopedDb } from '../../db/scoped'
import { toUserRef } from '../users/users.serialize'

const HOUR = 3_600_000
const DAY = 24 * HOUR

const startOfUtcHour = (t: number) => Math.floor(t / HOUR) * HOUR
const startOfUtcDay = (t: number) => Math.floor(t / DAY) * DAY

/**
 * Dashboard numbers for one sandbox. A sandbox holds at most a few hundred rows per table, so the
 * aggregation runs in memory over a handful of scoped queries rather than as hand-written SQL.
 * "Spent" always means CAPTURE ledger entries: money that has actually left a bidder for good.
 */
export async function getAnalytics(db: ScopedDb, now = new Date()): Promise<Analytics> {
  const nowMs = now.getTime()
  const since24h = new Date(nowMs - DAY)

  const [auctions, recentBids, allBidCounts, captures, orders, users, teams, pendingReviews] =
    await Promise.all([
      db.auction.findMany({ select: { id: true, category: true, status: true, resolution: true } }),
      db.bid.findMany({
        where: { createdAt: { gte: since24h } },
        select: { userId: true, createdAt: true },
      }),
      db.bid.groupBy({ by: ['userId'], _count: { _all: true } }),
      db.ledgerEntry.findMany({
        where: { type: 'CAPTURE' },
        select: { userId: true, auctionId: true, amount: true },
      }),
      db.order.findMany({
        select: { userId: true, auctionId: true, amount: true, createdAt: true },
      }),
      db.user.findMany({
        select: {
          id: true,
          displayName: true,
          avatarColor: true,
          teamId: true,
          role: true,
          availableBalance: true,
          heldBalance: true,
        },
      }),
      db.team.findMany({ select: { id: true, name: true, color: true } }),
      db.review.count({ where: { status: 'PENDING' } }),
    ])

  const categoryOf = new Map(auctions.map((a) => [a.id, a.category]))

  const spentBy = new Map<string, number>()
  for (const c of captures) spentBy.set(c.userId, (spentBy.get(c.userId) ?? 0) + c.amount)
  const winsBy = new Map<string, number>()
  for (const o of orders) winsBy.set(o.userId, (winsBy.get(o.userId) ?? 0) + 1)
  const bidsBy = new Map(allBidCounts.map((b) => [b.userId, b._count._all]))

  // Hourly bids for the last 24 hours, including the current partial hour.
  const firstHour = startOfUtcHour(nowMs) - 23 * HOUR
  const bidsPerHour = Array.from({ length: 24 }, (_, i) => ({
    hour: new Date(firstHour + i * HOUR).toISOString(),
    bids: 0,
  }))
  for (const bid of recentBids) {
    const index = Math.floor((bid.createdAt.getTime() - firstHour) / HOUR)
    if (index >= 0 && index < 24) bidsPerHour[index]!.bids++
  }

  // Daily items sold and revenue for the last 14 days (UTC days).
  const firstDay = startOfUtcDay(nowMs) - 13 * DAY
  const dailySales = Array.from({ length: 14 }, (_, i) => ({
    date: new Date(firstDay + i * DAY).toISOString().slice(0, 10),
    itemsSold: 0,
    revenue: 0,
  }))
  for (const order of orders) {
    const index = Math.floor((order.createdAt.getTime() - firstDay) / DAY)
    if (index >= 0 && index < 14) {
      dailySales[index]!.itemsSold++
      dailySales[index]!.revenue += order.amount
    }
  }

  const byCategory = new Map<string, { revenue: number; itemsSold: number }>()
  for (const order of orders) {
    const category = categoryOf.get(order.auctionId) ?? 'Other'
    const entry = byCategory.get(category) ?? { revenue: 0, itemsSold: 0 }
    entry.revenue += order.amount
    entry.itemsSold++
    byCategory.set(category, entry)
  }

  const teamLeaderboard = teams
    .map((team) => {
      const members = users.filter((u) => u.teamId === team.id)
      return {
        team,
        members: members.length,
        spent: members.reduce((t, m) => t + (spentBy.get(m.id) ?? 0), 0),
        wins: members.reduce((t, m) => t + (winsBy.get(m.id) ?? 0), 0),
      }
    })
    .sort((a, b) => b.spent - a.spent || a.team.name.localeCompare(b.team.name))

  const topBidders = users
    .filter((u) => u.role === 'USER')
    .map((u) => ({
      user: toUserRef(u),
      spent: spentBy.get(u.id) ?? 0,
      wins: winsBy.get(u.id) ?? 0,
      bids: bidsBy.get(u.id) ?? 0,
    }))
    .filter((b) => b.bids > 0 || b.wins > 0)
    .sort((a, b) => b.spent - a.spent || b.bids - a.bids)
    .slice(0, 8)

  return {
    kpis: {
      liveAuctions: auctions.filter((a) => a.status === 'LIVE').length,
      upcomingAuctions: auctions.filter((a) => a.status === 'UPCOMING').length,
      bidsLast24h: recentBids.length,
      activeBiddersLast24h: new Set(recentBids.map((b) => b.userId)).size,
      creditsInCirculation: users.reduce((t, u) => t + u.availableBalance + u.heldBalance, 0),
      creditsSpent: captures.reduce((t, c) => t + c.amount, 0),
      unsoldAwaitingAction: auctions.filter((a) => a.resolution === 'UNSOLD').length,
      pendingReviews,
    },
    bidsPerHour,
    dailySales,
    categoryRevenue: [...byCategory]
      .map(([category, v]) => ({ category, ...v }))
      .sort((a, b) => b.revenue - a.revenue),
    teamLeaderboard,
    topBidders,
  }
}
