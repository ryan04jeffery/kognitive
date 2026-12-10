# Kognitive Auction

A real-time team auction platform with per-visitor sandboxed demos.

> **Rebuild note:** This is a 2026 rebuild of a 2025–26 university team project whose original code was lost. It was recreated from my knowledge of the original, with AI assistance. A full list of improvements will be added here as the rebuild progresses.

🚧 Work in progress.

## Tech stack

- **Client:** React, Vite, TypeScript, Tailwind CSS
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
   tables use composite foreign keys `(sandboxId, xId) → (sandboxId, id)`, so MySQL itself rejects
   a row that points into another sandbox. A schema test fails if a new model or relation skips this.
2. **Data access:** feature code only receives a _scoped_ Prisma client
   ([`server/src/db/scoped.ts`](server/src/db/scoped.ts)), which ANDs `sandboxId` into every query,
   stamps it onto every insert, refuses cross-sandbox filters and moves, and verifies optional
   references. Raw SQL is not exposed. A lint rule stops feature code importing the base client.
3. **Integration tests:** two seeded sandboxes are created in a real MySQL database and every
   model is attacked from one side (reads by id, `OR` filters, bulk updates, smuggled creates,
   cross-sandbox foreign keys, deletion).

Seed data is generated relative to the moment a sandbox is created, never from hard-coded dates.
The generator replays a simulated bidding history under the real all-or-nothing rule, so every
user's balance matches their ledger exactly.
