import type { ClientToServerEvents, ServerToClientEvents, SocketAuth } from '@auction-house/shared'
import { io, type Socket } from 'socket.io-client'

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>

export function connectSocket(auth: SocketAuth): AppSocket {
  return io({ path: '/socket.io', auth, transports: ['websocket', 'polling'] })
}
