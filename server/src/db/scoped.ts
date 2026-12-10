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
 *    `Sandbox` table itself throws a `SandboxScopeError`;
 *  - writes to optional single-column references (which MySQL cannot check across sandboxes,
 *    see schema.prisma) are verified to point at rows in the same sandbox.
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
 * Optional references stored as single-column foreign keys. Required references use composite
 * (sandboxId, id) foreign keys and are enforced by MySQL; these are checked here instead.
 * `relistedFromId` is a plain column with no FK at all.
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

/** Collects referenced ids from write payloads, grouped by target model. */
function collectReferences(model: ModelName, rows: Row[]): Map<ModelName, Set<string>> {
  const refs = new Map<ModelName, Set<string>>()
  const fields = OPTIONAL_REFERENCES[model]
  if (!fields) return refs
  for (const row of rows) {
    for (const [field, target] of Object.entries(fields)) {
      const raw = row[field]
      const id = isRow(raw) ? raw.set : raw
      if (typeof id !== 'string') continue
      const ids = refs.get(target) ?? new Set<string>()
      ids.add(id)
      refs.set(target, ids)
    }
  }
  return refs
}

type CountDelegate = { count(args: { where: Row }): Promise<number> }

async function verifyReferences(
  prisma: BasePrismaClient,
  sandboxId: string,
  model: ModelName,
  rows: Row[],
) {
  for (const [target, ids] of collectReferences(model, rows)) {
    const key = (target.charAt(0).toLowerCase() + target.slice(1)) as keyof BasePrismaClient
    const delegate = prisma[key] as unknown as CountDelegate
    const found = await delegate.count({ where: { sandboxId, id: { in: [...ids] } } })
    if (found !== ids.size) {
      throw new SandboxScopeError(`${model} references a ${target} outside this sandbox`)
    }
  }
}

function writeRows(operation: string, args: Row): Row[] {
  const data = args.data
  if (operation === 'upsert') return [args.create, args.update].filter(isRow)
  if (Array.isArray(data)) return data.filter(isRow)
  return isRow(data) ? [data] : []
}

export function scopeToSandbox(prisma: BasePrismaClient, sandboxId: string) {
  if (!sandboxId) throw new SandboxScopeError('A sandboxId is required')

  const scoped = prisma.$extends({
    name: 'sandbox-scope',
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

          await verifyReferences(prisma, sandboxId, model, writeRows(operation, next))

          return query(next as typeof args)
        },
      },
    },
  })

  // A query-only extension leaves the model API unchanged, so the base type describes it exactly.
  return scoped as unknown as ScopedDb
}

/** The scoped client, minus raw SQL, the Sandbox table and client lifecycle methods. */
export type ScopedDb = Omit<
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
