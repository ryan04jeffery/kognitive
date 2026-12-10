import { socketRooms, type ServerToClientEvents } from '@kognitive/shared'

/**
 * Outbound real-time events. Services describe *what* happened; the bus decides how it reaches
 * clients. Production uses Socket.IO rooms; tests use the recording bus.
 */
export interface RealtimeBus {
  toSandbox<E extends keyof ServerToClientEvents>(
    sandboxId: string,
    event: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ): void
  toUser<E extends keyof ServerToClientEvents>(
    sandboxId: string,
    userId: string,
    event: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ): void
}

type Emitter = { to(room: string): { emit(event: string, ...args: unknown[]): unknown } }

export function createSocketBus(io: Emitter): RealtimeBus {
  return {
    toSandbox: (sandboxId, event, ...args) =>
      io.to(socketRooms.sandbox(sandboxId)).emit(event, ...args),
    toUser: (sandboxId, userId, event, ...args) =>
      io.to(socketRooms.user(sandboxId, userId)).emit(event, ...args),
  }
}

export interface RecordedEvent {
  room: string
  event: string
  payload: unknown
}

/** Test double that records every emitted event. */
export function createRecordingBus() {
  const events: RecordedEvent[] = []
  const bus: RealtimeBus = {
    toSandbox: (sandboxId, event, ...args) =>
      events.push({ room: socketRooms.sandbox(sandboxId), event, payload: args[0] }),
    toUser: (sandboxId, userId, event, ...args) =>
      events.push({ room: socketRooms.user(sandboxId, userId), event, payload: args[0] }),
  }
  return { bus, events }
}
