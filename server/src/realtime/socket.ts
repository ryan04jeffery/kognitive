import {
  socketRooms,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@auction-house/shared'
import type { Server as HttpServer } from 'node:http'
import { Server } from 'socket.io'
import { z } from 'zod'
import type { BasePrismaClient } from '../db/client'
import { scopeToSandbox } from '../db/scoped'
import { resolveSession } from '../modules/auth/session.service'
import { getSandbox } from '../sandbox/sandbox.service'

interface SocketData {
  sandboxId: string
  userId: string
}

const handshakeSchema = z.object({
  sandboxId: z.string().min(1).max(40),
  token: z.string().min(1).max(100),
})

/**
 * Socket.IO server. Each connection authenticates with its tab's session token and joins:
 *  - sbx:{id}:global        (everyone in the sandbox)
 *  - sbx:{id}:user:{userId} (private notices such as "you were outbid")
 *  - sbx:{id}:team:{teamId} (team chat, used from phase 3)
 * Rooms are namespaced by sandbox, so no event can cross between sandboxes.
 */
export function attachSocketServer(httpServer: HttpServer, prisma: BasePrismaClient) {
  const io = new Server<ClientToServerEvents, ServerToClientEvents, object, SocketData>(
    httpServer,
    {
      path: '/socket.io',
      maxHttpBufferSize: 16 * 1024,
    },
  )

  io.use(async (socket, next) => {
    const parsed = handshakeSchema.safeParse(socket.handshake.auth)
    if (!parsed.success) return next(new Error('unauthorized'))
    const { sandboxId, token } = parsed.data
    try {
      const sandbox = await getSandbox(prisma, sandboxId)
      const user = sandbox ? await resolveSession(scopeToSandbox(prisma, sandboxId), token) : null
      if (!user) return next(new Error('unauthorized'))

      socket.data = { sandboxId, userId: user.id }
      await socket.join([socketRooms.sandbox(sandboxId), socketRooms.user(sandboxId, user.id)])
      if (user.teamId) await socket.join(socketRooms.team(sandboxId, user.teamId))
      next()
    } catch (error) {
      console.error('[socket] handshake failed', error)
      next(new Error('unavailable'))
    }
  })

  io.on('connection', (socket) => {
    socket.emit('hello', { serverTime: new Date().toISOString() })
  })

  return io
}

const SANDBOX_ROOM = /^sbx:([^:]+):global$/

/** Sandboxes with at least one open connection right now (this server instance). */
export function activeSandboxIds(io: {
  of(nsp: string): { adapter: { rooms: Map<string, Set<string>> } }
}) {
  const ids: string[] = []
  for (const [room, members] of io.of('/').adapter.rooms) {
    const match = SANDBOX_ROOM.exec(room)
    if (match && members.size > 0) ids.push(match[1]!)
  }
  return ids
}
