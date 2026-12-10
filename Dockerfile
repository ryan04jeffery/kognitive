# syntax=docker/dockerfile:1

# One image serves the API, the WebSocket server and the built React app from the same origin.

ARG NODE_VERSION=22

# ---- build: install everything, compile client and server ----
FROM node:${NODE_VERSION}-slim AS build
WORKDIR /app
# Manifests first so the dependency layer is cached until they change.
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY client/package.json client/
COPY server/package.json server/prisma.config.ts server/
COPY server/prisma server/prisma
RUN npm ci
COPY . .
RUN npm run build

# ---- deps: production dependencies of the server only ----
FROM node:${NODE_VERSION}-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY client/package.json client/
COPY server/package.json server/prisma.config.ts server/
COPY server/prisma server/prisma
RUN npm ci --omit=dev --workspace=server --include-workspace-root=false \
  && npm cache clean --force

# ---- runtime ----
FROM node:${NODE_VERSION}-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps --chown=node:node /app/node_modules node_modules
COPY --chown=node:node server/package.json server/prisma.config.ts server/
COPY --chown=node:node server/prisma server/prisma
COPY --from=build --chown=node:node /app/server/dist server/dist
COPY --from=build --chown=node:node /app/client/dist client/dist
USER node
WORKDIR /app/server
EXPOSE 4000
# Apply pending migrations, then hand PID 1 to node so it receives SIGTERM directly.
CMD ["sh", "-c", "../node_modules/.bin/prisma migrate deploy && exec node dist/index.js"]
