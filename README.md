# Kognitive Auction

A real-time team auction platform with per-visitor sandboxed demos.

> **Rebuild note:** This is a 2026 rebuild of a 2025–26 university team project whose original code was lost. It was recreated from my knowledge of the original, with AI assistance. A full list of improvements will be added here as the rebuild progresses.

🚧 Work in progress.

## Tech stack

- **Client:** React, Vite, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, Recharts
- **Server:** Node.js, Express, TypeScript, Socket.IO, Zod
- **Database:** MySQL via Prisma
- **Tooling:** npm workspaces, Vitest, oxlint, Prettier, GitHub Actions

## Repository layout

```
client/            React SPA
server/            Express API + Socket.IO
packages/shared/   Zod schemas and types shared by client and server
docker/            Local MySQL init scripts
```

## Local development

Requirements: Node 22+, Docker.

```bash
cp .env.example .env
npm install
npm run db:up      # start MySQL in Docker (localhost:3307, root / kognitive)
npm run dev        # server on :4000, client on :5173 (proxies /api and /socket.io)
```

| Command                | What it does                        |
| ---------------------- | ----------------------------------- |
| `npm run lint`         | oxlint across the repo              |
| `npm run format`       | Prettier                            |
| `npm run typecheck`    | `tsc` in every workspace            |
| `npm test`             | Vitest (shared, server and client)  |
| `npm run build`        | Production build of server/client   |
| `npm run db:migrate`   | Create/apply a Prisma migration     |
| `npm run db:seed-demo` | Create a demo sandbox in the dev DB |

To browse data in a SQL client (e.g. DBeaver), connect to `localhost:3307`, user `root`,
password `kognitive`, database `kognitive`. Change the schema only through
`server/prisma/schema.prisma` + migrations, never directly in the database.

## Per-visitor sandboxes: how isolation works

Every visitor gets their own sandbox: a full, isolated copy of the app's data. Isolation is
enforced in three layers, each covered by tests:

1. **Schema:** every table except `Sandbox` has a required `sandboxId`. Relations between tenant
   tables use composite foreign keys `(sandboxId, xId) → (sandboxId, id)`, and optional references
   are guarded by `BEFORE INSERT/UPDATE` triggers, so MySQL itself rejects any row that points into
   another sandbox. A schema test fails if a new model, relation or reference skips this.
2. **Data access:** feature code only receives a _scoped_ Prisma client
   ([`server/src/db/scoped.ts`](server/src/db/scoped.ts)), which ANDs `sandboxId` into every query,
   stamps it onto every insert, and refuses cross-sandbox filters and moves. Raw SQL is not exposed.
   A lint rule stops feature code importing the base client.
3. **Integration tests:** two seeded sandboxes are created in a real MySQL database and every
   model is attacked from one side (reads by id, `OR` filters, bulk updates, smuggled creates,
   cross-sandbox foreign keys, deletion).

## Bidding correctness

Bids are all-or-nothing: a bid is the bidder's entire available balance, held until they win or
are outbid. Each bid runs in a transaction using optimistic concurrency: it claims the auction with
`UPDATE … WHERE version = ?` and the bidder's funds with `UPDATE … WHERE availableBalance = ?`, and
retries on a lost race. Concurrency tests fire a dozen simultaneous bids at one auction (and one
user's balance at two auctions) and check that exactly one consistent winner emerges and every
balance still reconciles with the ledger; removing either guard makes those tests fail.

## Real-time

Socket.IO connections authenticate with the tab's session token and join rooms namespaced by
sandbox: `sbx:{id}:global` (bids, auction status, global chat, announcements),
`sbx:{id}:team:{teamId}` (team chat) and `sbx:{id}:user:{userId}` (outbid / win notices and balance
changes). Messages are sent over HTTP (validated, size-limited and rate-limited) and fanned out to
the right room; chat history is stored and paged with a `(createdAt, id)` cursor. An integration
test runs real socket clients against a live server to prove team messages reach only that team
and nothing crosses between sandboxes. When an admin moves someone to another team, their open
connections switch team rooms on the spot, with no reconnect needed.

## Admin dashboard and winners

Admins get a dashboard at `/s/:id/admin`:

- **Overview:** KPIs, bids per hour, sales by day, spend by category, a team leaderboard and top
  bidders. It refreshes as bids arrive.
- **Auctions:** create, schedule, edit and delete.
- **Users:** add people, edit them, move them between teams and set balances.
- **Teams:** create, rename, recolour and delete.
- **Unsold items:** relist an item, or reassign it to a bidder at a set price.
- **Reviews:** approve or reject.

Every money change goes through the same ledger as bidding:

- A balance set by an admin is a signed `ADJUST`.
- A reassignment is charged as `HOLD` then `CAPTURE`, exactly like a won bid.

So the per-user ledger invariant still holds, and the tests check it after each admin action.

Edits use the auction's version number, so they can't silently interleave with a bid. Once
someone has bid, the start time and starting bid are locked.

Winners get a **My wins** page. There they choose pickup or campus courier and leave a 1–5 star
review. Reviews appear on the item page once an admin approves them.

The charts follow a few fixed rules:

- One validated brand hue.
- Thin columns with rounded data-ends.
- Hairline grids.
- Selective labels: only the peak value.
- A hover tooltip.
- A "Show table" view, so no number is hover-only.

## The demo layer

- **Sandboxes per visitor.** "Explore the live demo" creates a seeded sandbox and remembers it in an
  httpOnly cookie, so the landing page can offer "Continue". The cookie is a convenience, not a
  credential.
- **Limits.** Creation is limited per IP per hour; IPs are stored only as salted hashes. A global cap
  bounds the number of live sandboxes. Sandboxes idle for 24 hours are deleted with everything in
  them. An open tab counts as activity.
- **Personas.** Switch who you are from the **Demo** menu, or open another persona in a new tab and
  bid against yourself. Sessions are per tab.
- **Email sign-in.** The original app's one-time email codes also work: 6 digits, stored hashed,
  10-minute expiry, single use, five guesses. There's no mail server, so a "demo inbox" shows the
  code.
- **Simulated bidders.** Four bots bid and chat, but only while someone has the sandbox open and
  only through the same `placeBid` path as people, so every bidding guarantee applies to them too.
  Under all-or-nothing a leading bot has nothing left to bid with, so bots short of KogBucks get an
  allowance now and then (through the ledger, capped so they can't out-earn people). They can be
  paused.
- **Time controls.** "Skip to the next auction ending" and "Jump ahead 1 hour" move every unfinished
  auction's times earlier. The normal scheduler then opens and settles them, exactly as if the time
  had passed.
- **Reset.** Replaces the sandbox with a freshly seeded one; other open tabs follow along.

Seed data is generated relative to the moment a sandbox is created, never from hard-coded dates.
The generator replays a simulated bidding history under the real all-or-nothing rule, so every
user's balance matches their ledger exactly.

## Accessibility, dark mode and performance

- **Checked with axe.** Every page passes axe-core's WCAG 2.1 AA rules in both light and dark mode:
  landing, persona picker, auctions, auction detail, wins, chat and all six admin pages.
- **Keyboard and screen readers.** A "Skip to content" link, one heading outline per page, labelled
  segmented controls for filters, and a focusable chat log.
- **Reduced motion.** The live "pulse" and other animations stop when the OS asks for reduced motion.
- **Dark mode.** Light, dark, or follow the system, from the user menu. The choice is applied before
  first paint by a small external script, so there is no white flash and no inline script for the
  CSP to allow. Dark colours are chosen separately rather than inverted, and checked for contrast.
- **Mobile.** On narrow screens the header shows your available and held KogBucks in a strip of their
  own, so you can always see what's tied up in leading bids.
- **Bundle.** Every page is lazy-loaded, React sits in its own long-cached chunk, and the charts
  library loads only on the admin overview. A first visit downloads about 140 KB of compressed
  JavaScript.
