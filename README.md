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
npm run db:up      # start MySQL in Docker (localhost:3306, root / kognitive)
npm run dev        # server on :4000, client on :5173 (proxies /api and /socket.io)
```

| Command             | What it does                       |
| ------------------- | ---------------------------------- |
| `npm run lint`      | oxlint across the repo             |
| `npm run format`    | Prettier                           |
| `npm run typecheck` | `tsc` in every workspace           |
| `npm test`          | Vitest (shared, server and client) |
| `npm run build`     | Production build of server/client  |
