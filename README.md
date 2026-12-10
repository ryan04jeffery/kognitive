# Kognitive Auction

A real-time team auction platform where every bid is all-or-nothing, with a private, seeded
sandbox for every visitor.

<!-- Replace with the Railway URL once deployed. -->

**Live demo:** _deploying soon_

![Tour of the demo: welcome screen, persona picker, live auctions, chat, admin dashboard and dark mode](docs/demo.gif)

> **Rebuild note:** This is a 2026 rebuild of a 2025–26 university team project whose original
> code was lost. It was recreated from my knowledge of the original, with AI assistance. It isn't an
> exact copy: the idea is the same, and several parts are improved.

### What's new in the rebuild

- **A private sandbox for every visitor**, seeded with realistic data, so anyone can try it as the
  admin and as bidders without affecting anyone else.
- **Bidding that stays correct under concurrency:** simultaneous bids can't both win, and every
  balance matches an append-only ledger.
- **Everything live over WebSockets:** prices, outbid notices, team chat and announcements.
- **Simulated bidders** and time controls, so there is always something happening.
- **An admin dashboard** with live analytics, plus tools for unsold items, users, teams and reviews.
- **Accessible, responsive and dark-mode ready**, checked with axe on every page.
- **Tested and deployed like production:** unit, integration and end-to-end tests in CI, a Docker
  image, and a strict content security policy.

## Tech stack

- **Client:** React, Vite, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, Recharts
- **Server:** Node.js, Express, TypeScript, Socket.IO, Zod
- **Database:** MySQL via Prisma
- **Tooling:** npm workspaces, Vitest, Playwright + axe-core, oxlint, Prettier, GitHub Actions
- **Deployment:** Docker, Railway

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    SPA["React SPA<br/>(TanStack Query)"]
  end
  subgraph Container["Docker container (one Railway service)"]
    direction TB
    EX["Express<br/>REST API + static client"]
    IO["Socket.IO<br/>rooms per sandbox / team / user"]
    JOBS["Jobs<br/>scheduler, bots, expiry sweep"]
  end
  DB[("MySQL<br/>every row tagged with sandboxId")]

  SPA -- "HTTPS /api (session token)" --> EX
  SPA <-- "WebSocket /socket.io" --> IO
  EX -- "Prisma, scoped to the sandbox" --> DB
  JOBS --> DB
  EX -- "events" --> IO
  JOBS -- "events" --> IO
```

The browser talks to one origin. Express serves the built client and the JSON API; Socket.IO shares
the same HTTP server and pushes events into rooms. Feature code only ever gets a database client
scoped to the current sandbox, and triggers in MySQL reject any row that points across sandboxes.
Everything a client and server exchange is described once, as Zod schemas in `packages/shared`.

## Repository layout

```
client/            React SPA
server/            Express API + Socket.IO
packages/shared/   Zod schemas and types shared by client and server
e2e/               Playwright end-to-end tests (run against the production build)
docker/            Local MySQL init scripts
docs/              README assets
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
| `npm run e2e`          | Playwright against the built app    |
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

## Testing

- **Unit and integration (Vitest):** run against a real MySQL database. They cover concurrent
  bidding, ledger invariants, settlement, sandbox isolation (including real socket clients), the
  admin tools, demo controls and the HTTP layer.
- **End-to-end (Playwright):** drive the production build in Chromium, with the real CSP, cookies
  and WebSockets. One test explores the demo as a bidder; another has the admin send an
  announcement and checks that it reaches a bidder's tab live. Each test fails on any console error,
  so a CSP violation can't slip through, and pages are scanned with axe for WCAG 2.1 AA issues.

```bash
npm run build
E2E_DATABASE_URL=mysql://root:kognitive@localhost:3307/kognitive npm run e2e
```

CI runs lint, formatting, type checks, Vitest, the build, the e2e suite and a Docker build on every
push.

## Deployment

The app ships as one Docker image: Express serves the API, the WebSocket server and the built
client from the same origin. On start the container applies pending Prisma migrations, then starts
the server. It runs as a non-root user.

```bash
docker build -t kognitive .
docker run -p 4000:4000 \
  -e DATABASE_URL=mysql://user:pass@host:3306/kognitive \
  -e IP_HASH_SALT="$(openssl rand -hex 32)" \
  -e HTTPS_ONLY=0 \
  kognitive
```

### Railway

`railway.json` builds the Dockerfile, health-checks `GET /api/health` (which also pings the
database and returns 503 if it can't reach it) and runs a single replica. Socket rooms, rate limits
and background jobs live in memory, so the app is designed for one instance.

1. Create a project from this GitHub repo, then add a **MySQL** database to it.
2. On the app service, set these variables:

   | Variable       | Value                                              |
   | -------------- | -------------------------------------------------- |
   | `DATABASE_URL` | `${{MySQL.MYSQL_URL}}` (reference to the database) |
   | `IP_HASH_SALT` | a long random string, e.g. `openssl rand -hex 32`  |
   | `TRUST_PROXY`  | `1` (Railway's proxy sits in front of the app)     |
   | `NODE_ENV`     | `production` (already set in the image)            |

   `PORT` is provided by Railway. `HTTPS_ONLY` defaults to on in production, which adds HSTS and
   `upgrade-insecure-requests`.

3. Under **Networking**, generate a public domain.

Secrets live only in Railway's variables. `.env` files are git-ignored and excluded from the Docker
build context.

### Security headers

Helmet sets a strict content security policy: scripts, fonts and connections are limited to the
site's own origin, there are no inline scripts (the theme is applied by a small external file) and
the site can't be framed. Inline styles are allowed because Radix and Recharts position elements
with style attributes.
