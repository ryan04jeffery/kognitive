/**
 * Creates a sandbox in the development database so the data can be explored (e.g. in DBeaver).
 *
 *   npm run db:seed-demo              # pre-loaded demo sandbox
 *   npm run db:seed-demo -- --blank   # empty sandbox with only an admin
 */
import { loadEnv } from '../config/env'
import { createPrismaClient } from '../db/client'
import { createSandbox } from '../sandbox/sandbox.service'

const env = loadEnv()
const prisma = createPrismaClient(env.DATABASE_URL, { connectionLimit: 2 })
const kind = process.argv.includes('--blank') ? 'BLANK' : 'DEMO'

try {
  const sandbox = await createSandbox(prisma, { kind })
  const where = { sandboxId: sandbox.id }
  const [users, auctions, bids] = await Promise.all([
    prisma.user.count({ where }),
    prisma.auction.count({ where }),
    prisma.bid.count({ where }),
  ])
  console.warn(`Created ${kind} sandbox ${sandbox.id} (seed ${sandbox.seed})`)
  console.warn(`  ${users} users, ${auctions} auctions, ${bids} bids`)
  console.warn(`  SQL: SELECT * FROM Auction WHERE sandboxId = '${sandbox.id}';`)
} finally {
  await prisma.$disconnect()
}
