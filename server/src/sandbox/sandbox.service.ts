import { randomInt } from 'node:crypto'
import type { BasePrismaClient } from '../db/client'
import { scopeToSandbox } from '../db/scoped'
import type { SandboxKind } from '../generated/prisma/enums'
import { generateSandboxData } from './seed/generate'
import { writeSeedData } from './seed/write'

/**
 * Sandbox lifecycle. This is infrastructure code, so it holds the base client: it is the only
 * place that creates or deletes rows in the Sandbox table.
 */

export interface CreateSandboxOptions {
  kind: SandboxKind
  /** Defaults to the current time. Seed data is generated relative to it. */
  now?: Date
  /** Defaults to a random seed. Pass one to reproduce a sandbox exactly. */
  seed?: number
  creatorIpHash?: string | null
}

export async function createSandbox(prisma: BasePrismaClient, options: CreateSandboxOptions) {
  const now = options.now ?? new Date()
  const seed = options.seed ?? randomInt(2 ** 31)

  const sandbox = await prisma.sandbox.create({
    data: {
      kind: options.kind,
      seed,
      creatorIpHash: options.creatorIpHash ?? null,
      createdAt: now,
      lastActiveAt: now,
    },
  })

  try {
    const data = generateSandboxData({ sandboxId: sandbox.id, kind: options.kind, now, seed })
    await writeSeedData(scopeToSandbox(prisma, sandbox.id), data)
  } catch (error) {
    // Never leave a half-seeded sandbox behind.
    await prisma.sandbox.delete({ where: { id: sandbox.id } }).catch(() => undefined)
    throw error
  }

  return sandbox
}

export function getSandbox(prisma: BasePrismaClient, sandboxId: string) {
  return prisma.sandbox.findUnique({ where: { id: sandboxId } })
}

/** Records activity so the sandbox is not reclaimed by the expiry job. */
export async function touchSandbox(prisma: BasePrismaClient, sandboxId: string, now = new Date()) {
  await prisma.sandbox.updateMany({ where: { id: sandboxId }, data: { lastActiveAt: now } })
}

/** Deletes a sandbox; every tenant row goes with it via ON DELETE CASCADE. */
export async function deleteSandbox(prisma: BasePrismaClient, sandboxId: string) {
  await prisma.sandbox.deleteMany({ where: { id: sandboxId } })
}
