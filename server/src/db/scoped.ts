import { Prisma } from '../generated/prisma/client'
import type { BasePrismaClient } from './client'

/**
 * Sandbox-scoped data access.
 *
 * `scopeToSandbox(prisma, id)` returns a Prisma client that can only see and change rows belonging
 * to one sandbox. Every query on a tenant model is rewritten by a query extension:
 *
 *  - reads, updates, deletes, counts and aggregates get `sandboxId` ANDed into their `where`;
 *  - creates and upserts get `sandboxId` stamped onto their data;
 *  - any attempt to name a different sandbox, move a row between sandboxes, or reach the
 *    `Sandbox` table itself throws a `SandboxScopeError`.
 *
 * References between rows are enforced by MySQL itself: composite foreign keys for required
 * relations and triggers for optional ones (see OPTIONAL_REFERENCES). Keeping those checks in the
 * database means they run inside the caller's transaction and need no extra connection.
 *
 * Raw SQL and other escape hatches are removed from the returned type.
 */

export class SandboxScopeError extends Error {
  override name = 'SandboxScopeError'
}

type ModelName = Prisma.ModelName

/** Every model except the tenant root is a tenant model. */
export const TENANT_MODELS: readonly ModelName[] = Object.values(Prisma.ModelName).filter(
  (m) => m !== Prisma.ModelName.Sandbox,
)

/**
 * Optional references stored as single-column foreign keys (Prisma cannot make them composite).
 * Each one is guarded by BEFORE INSERT/UPDATE triggers that reject cross-sandbox values; see the
 * `cross_sandbox_reference_triggers` migration. `relistedFromId` has no FK, only the triggers.
 */
export const OPTIONAL_REFERENCES: Partial<Record<ModelName, Record<string, ModelName>>> = {
  User: { teamId: 'Team' },
  Auction: { currentLeaderId: 'User', winnerId: 'User', relistedFromId: 'Auction' },
  LedgerEntry: { auctionId: 'Auction' },
  ChatMessage: { teamId: 'Team' },
}

const WHERE_OPERATIONS = new Set([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
  'update',
  'updateMany',
  'updateManyAndReturn',
  'delete',
  'deleteMany',
  'upsert',
])
const CREATE_OPERATIONS = new Set(['create', 'createMany', 'createManyAndReturn'])
const UPDATE_DATA_OPERATIONS = new Set(['update', 'updateMany', 'updateManyAndReturn'])

type Row = Record<string, unknown>

const isRow = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function assertSameSandbox(value: unknown, sandboxId: string, where: string) {
  if (value !== undefined && value !== sandboxId) {
    throw new SandboxScopeError(`${where} names a different sandbox`)
  }
}

function scopeWhere(where: unknown, sandboxId: string): Row {
  const scoped: Row = isRow(where) ? { ...where } : {}
  assertSameSandbox(scoped.sandboxId, sandboxId, 'Query filter')
  // Compound unique keys such as `sandboxId_id: { sandboxId, id }`.
  for (const [key, value] of Object.entries(scoped)) {
    if (key.startsWith('sandboxId_') && isRow(value)) {
      assertSameSandbox(value.sandboxId, sandboxId, `Unique key ${key}`)
    }
  }
  scoped.sandboxId = sandboxId
  return scoped
}

function scopeCreateData(data: unknown, sandboxId: string): Row {
  if (!isRow(data)) throw new SandboxScopeError('Create data must be an object')
  if ('sandbox' in data) {
    throw new SandboxScopeError(
      'Use the sandboxId scalar, not a `sandbox` relation, in scoped writes',
    )
  }
  assertSameSandbox(data.sandboxId, sandboxId, 'Create data')
  return { ...data, sandboxId }
}

function checkUpdateData(data: unknown, sandboxId: string) {
  if (!isRow(data)) return
  if ('sandbox' in data) throw new SandboxScopeError('Rows cannot be moved between sandboxes')
  const value = isRow(data.sandboxId) ? data.sandboxId.set : data.sandboxId
  if (value !== undefined && value !== sandboxId) {
    throw new SandboxScopeError('Rows cannot be moved between sandboxes')
  }
}

export function scopeToSandbox(prisma: BasePrismaClient, sandboxId: string) {
  if (!sandboxId) throw new SandboxScopeError('A sandboxId is required')

  const scoped = prisma.$extends({
    name: 'sandbox-scope',
    client: { $sandboxId: sandboxId },
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (model === Prisma.ModelName.Sandbox) {
            throw new SandboxScopeError('The Sandbox table is not reachable from a scoped client')
          }
          const next: Row = isRow(args) ? { ...args } : {}

          if (WHERE_OPERATIONS.has(operation)) next.where = scopeWhere(next.where, sandboxId)

          if (CREATE_OPERATIONS.has(operation)) {
            next.data = Array.isArray(next.data)
              ? next.data.map((row) => scopeCreateData(row, sandboxId))
              : scopeCreateData(next.data, sandboxId)
          }
          if (UPDATE_DATA_OPERATIONS.has(operation)) checkUpdateData(next.data, sandboxId)
          if (operation === 'upsert') {
            next.create = scopeCreateData(next.create, sandboxId)
            checkUpdateData(next.update, sandboxId)
          }

          return query(next as typeof args)
        },
      },
    },
  })

  // A query-only extension leaves the model API unchanged, so the base type describes it exactly.
  return scoped as unknown as ScopedDb
}

/**
 * The scoped client, minus raw SQL, the Sandbox table and client lifecycle methods. Writes pass
 * `sandboxId: db.$sandboxId` explicitly so inputs stay fully typed; the extension verifies it.
 */
export type ScopedDb = { readonly $sandboxId: string } & Omit<
  BasePrismaClient,
  | 'sandbox'
  | '$queryRaw'
  | '$queryRawUnsafe'
  | '$executeRaw'
  | '$executeRawUnsafe'
  | '$extends'
  | '$connect'
  | '$disconnect'
  | '$on'
>

/** The client handed to `db.$transaction(async (tx) => …)` callbacks. Still sandbox-scoped. */
export type ScopedTx = Omit<ScopedDb, '$transaction' | '$sandboxId'>
