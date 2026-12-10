# Kognitive Auction

A live auction app for teams. People bid play money (KogBucks) on prizes, and every price,
outbid notice and chat message updates in real time.

**Try it:** [kognitive.142-93-153-125.sslip.io](https://kognitive.142-93-153-125.sslip.io). No
sign-up: you get your own private sandbox with teams, lots and a bidding history already in it.

![Tour of the demo](docs/demo.gif)

## Background

Kognitive started as a team project in my 2025–26 university course. When I went to put it on my
resume the original code was gone, so I rebuilt it from scratch in 2026, with AI assistance. The
idea is the same; a few things changed along the way:

- **Open bidding.** In the original, every bid was your whole balance. Now you bid any amount from
  the minimum up to what you have, and only that amount is held while you lead.
- **Team lots.** Every auction belongs to one team, and only that team's members can bid on it.
  The admin picks the team when creating the lot.
- **A sandbox per visitor**, so anyone can play admin and bidder without stepping on anyone else.
- **Simulated bidders** and time controls, so there's always something happening.
- **An admin dashboard** with live analytics, plus tools for teams, balances, unsold items and
  reviews.

## Stack

React, Vite, TypeScript, Tailwind and shadcn/ui on the front end. Express, Socket.IO and Zod on the
back end, with MySQL through Prisma. Tested with Vitest and Playwright, checked in GitHub Actions,
and shipped as a Docker image.

```
client/            React app
server/            Express API, Socket.IO, background jobs
packages/shared/   Zod schemas and types used by both sides
e2e/               Playwright tests, run against the production build
deploy/            Server setup (see deploy/README.md)
```

## Running it locally

You need Node 22+ and Docker.

```bash
cp .env.example .env
npm install
npm run db:up      # MySQL in Docker on localhost:3307
npm run dev        # API on :4000, app on :5173
```

Other scripts: `npm test`, `npm run e2e`, `npm run lint`, `npm run typecheck`, `npm run build`,
`npm run db:migrate`.

## How it works

**Sandboxes.** Every visitor gets a full, isolated copy of the data. Each table carries a
`sandboxId`; relations use composite foreign keys so MySQL itself rejects a row that points into
another sandbox, and feature code only ever gets a database client scoped to the current sandbox.
Idle sandboxes are deleted after 24 hours. There are tests that try to read, update and link
across sandboxes and expect every attempt to fail.

**Bidding.** A bid has to be at least the current price plus a step (5, 10, 25 or 50 KogBucks
depending on the price) and no more than what you have available. The amount is held until you
win or get outbid. Each bid runs in a transaction that claims the auction by version number and
the bidder's funds with a conditional update, so two bids landing at the same moment can't both
win and nobody can spend the same KogBucks twice. Every balance change goes through an
append-only ledger, and tests check that balances still add up after concurrent bids, settlement
and admin changes.

**Real time.** Socket.IO rooms per sandbox, per team and per user carry bids, outbid and win
notices, team chat and announcements. Messages are sent over HTTP (validated and rate-limited) and
fanned out to the right room.

**Demo extras.** Switch persona from the Demo menu, or open a second tab as someone else and bid
against yourself. A few bots bid and chat through the same code path as people. You can skip ahead
to the next auction ending, pause the bots, or reset the whole sandbox.

**Accessibility.** Every page passes axe's WCAG 2.1 AA checks in light and dark mode, works with a
keyboard, and respects reduced motion.

## Deployment

One Docker image serves the API, WebSockets and the built client from the same origin, and applies
database migrations on start. It runs on a small DigitalOcean Droplet behind Caddy, which handles
HTTPS. Merging to `main` runs CI, publishes the image and deploys it automatically. Setup steps are
in [deploy/README.md](deploy/README.md).
