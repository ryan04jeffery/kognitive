import { createServer } from 'node:http'
import { Server as SocketServer } from 'socket.io'
import { createApp } from './app'
import { loadEnv } from './config/env'

const env = loadEnv()
const app = createApp()
const httpServer = createServer(app)

// Socket.IO is attached now so the client can connect; rooms and events arrive in later phases.
const io = new SocketServer(httpServer, { path: '/socket.io' })
io.on('connection', (socket) => {
  socket.emit('hello', { connectedAt: new Date().toISOString() })
})

httpServer.listen(env.PORT, () => {
  console.warn(`[server] listening on http://localhost:${env.PORT} (${env.NODE_ENV})`)
})

function shutdown(signal: string) {
  console.warn(`[server] ${signal} received, shutting down`)
  io.close()
  httpServer.close(() => process.exit(0))
}
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
