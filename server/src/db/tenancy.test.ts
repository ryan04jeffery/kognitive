import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { OPTIONAL_REFERENCES, TENANT_MODELS } from './scoped'

/**
 * Guard rails on the schema itself, so a future model or relation cannot quietly opt out of
 * sandbox isolation. These read schema.prisma directly; no database needed.
 */

const schema = readFileSync(new URL('../../prisma/schema.prisma', import.meta.url), 'utf8')

const models = [...schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)].map(([, name, body]) => ({
  name: name!,
  body: body!,
}))
const modelNames = new Set(models.map((m) => m.name))

const migrationsDir = new URL('../../prisma/migrations/', import.meta.url)
const migrationsSql = readdirSync(migrationsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => readFileSync(new URL(`${entry.name}/migration.sql`, migrationsDir), 'utf8'))
  .join('\n')

describe('schema tenancy rules', () => {
  it('treats every model except Sandbox as a tenant model', () => {
    expect([...TENANT_MODELS].sort()).toEqual(
      models
        .map((m) => m.name)
        .filter((n) => n !== 'Sandbox')
        .sort(),
    )
  })

  it.each(models.filter((m) => m.name !== 'Sandbox'))(
    '$name has a required sandboxId, a cascade to Sandbox and a (sandboxId, id) key',
    ({ body }) => {
      expect(body).toMatch(/^\s+sandboxId\s+String\s*$/m)
      expect(body).toMatch(
        /sandbox\s+Sandbox\s+@relation\(fields: \[sandboxId\], references: \[id\], onDelete: Cascade\)/,
      )
      expect(body).toMatch(/@@unique\(\[sandboxId, id\]\)/)
    },
  )

  it('uses composite (sandboxId, …) foreign keys for every required tenant relation', () => {
    const offenders: string[] = []
    let checked = 0
    for (const model of models.filter((m) => m.name !== 'Sandbox')) {
      for (const [, field, type, optional, fields] of model.body.matchAll(
        /^\s+(\w+)\s+(\w+)(\?)?\s+@relation\((?:"\w+",\s*)?fields: \[([^\]]+)\]/gm,
      )) {
        if (type === 'Sandbox' || !modelNames.has(type!)) continue
        checked++
        const columns = fields!.split(',').map((c) => c.trim())
        if (optional) {
          // Optional relations cannot be composite in Prisma; they must be checked in code instead.
          const column = columns[0]!
          if (
            OPTIONAL_REFERENCES[model.name as keyof typeof OPTIONAL_REFERENCES]?.[column] !== type
          ) {
            offenders.push(`${model.name}.${field} (optional, missing from OPTIONAL_REFERENCES)`)
          }
        } else if (columns[0] !== 'sandboxId') {
          offenders.push(`${model.name}.${field} (required, not composite)`)
        }
      }
    }
    // Guard against the pattern silently matching nothing.
    expect(checked).toBeGreaterThanOrEqual(20)
    expect(offenders).toEqual([])
  })

  it.each(
    Object.entries(OPTIONAL_REFERENCES).flatMap(([model, fields]) =>
      Object.keys(fields!).map((column) => ({ model, column })),
    ),
  )('$model $column is guarded by insert and update triggers', ({ model, column }) => {
    for (const event of ['insert', 'update']) {
      const trigger = new RegExp(
        `CREATE TRIGGER \`${model}_sandbox_refs_${event}\`[\\s\\S]*?NEW\\.\`${column}\`[\\s\\S]*?END;`,
      )
      expect(migrationsSql).toMatch(trigger)
    }
  })
})
