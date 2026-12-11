import { socketRooms, type ServerToClientEvents } from '@auction-house/shared'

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
  toTeam<E extends keyof ServerToClientEvents>(
    sandboxId: string,
    teamId: string,
    event: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ): void
  /** Moves a user's open connections from one team room to another (either may be null). */
  moveUserTeam(
    sandboxId: string,
    userId: string,
    fromTeamId: string | null,
    toTeamId: string | null,
  ): void
}

type Emitter = {
  to(room: string): { emit(event: string, ...args: unknown[]): unknown }
  in(room: string): { socketsJoin(room: string): void; socketsLeave(room: string): void }
}

export function createSocketBus(io: Emitter): RealtimeBus {
  return {
    toSandbox: (sandboxId, event, ...args) =>
      io.to(socketRooms.sandbox(sandboxId)).emit(event, ...args),
    toUser: (sandboxId, userId, event, ...args) =>
      io.to(socketRooms.user(sandboxId, userId)).emit(event, ...args),
    toTeam: (sandboxId, teamId, event, ...args) =>
      io.to(socketRooms.team(sandboxId, teamId)).emit(event, ...args),
    moveUserTeam: (sandboxId, userId, fromTeamId, toTeamId) => {
      const sockets = io.in(socketRooms.user(sandboxId, userId))
      if (fromTeamId) sockets.socketsLeave(socketRooms.team(sandboxId, fromTeamId))
      if (toTeamId) sockets.socketsJoin(socketRooms.team(sandboxId, toTeamId))
    },
  }
}

export interface RecordedEvent {
  room: string
  event: string
  payload: unknown
}

export interface RecordedMove {
  userId: string
  fromTeamId: string | null
  toTeamId: string | null
}

/** Test double that records every emitted event. */
export function createRecordingBus() {
  const events: RecordedEvent[] = []
  const moves: RecordedMove[] = []
  const bus: RealtimeBus = {
    toSandbox: (sandboxId, event, ...args) =>
      events.push({ room: socketRooms.sandbox(sandboxId), event, payload: args[0] }),
    toUser: (sandboxId, userId, event, ...args) =>
      events.push({ room: socketRooms.user(sandboxId, userId), event, payload: args[0] }),
    toTeam: (sandboxId, teamId, event, ...args) =>
      events.push({ room: socketRooms.team(sandboxId, teamId), event, payload: args[0] }),
    moveUserTeam: (_sandboxId, userId, fromTeamId, toTeamId) =>
      moves.push({ userId, fromTeamId, toTeamId }),
  }
  return { bus, events, moves }
}
