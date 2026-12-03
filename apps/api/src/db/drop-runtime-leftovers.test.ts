import { expect, test } from 'bun:test'
import { sql } from 'kysely'
import { createDatabase, destroyDatabase } from './connection'
import { migrateToLatest } from './migrator'
import { shippedMigrations } from './migration-provider'

const MIGRATION = '20261203T000005_drop_runtime_leftovers'

async function migratedFrom(seed: (db: ReturnType<typeof createDatabase>) => Promise<void>) {
  const db = createDatabase()
  const all = await shippedMigrations().getMigrations()
  const previous = Object.fromEntries(Object.entries(all).filter(([name]) => name < MIGRATION))
  await migrateToLatest(db, { migrations: { getMigrations: async () => previous } })
  await seed(db)
  await migrateToLatest(db)
  return db
}

test("the removed runtime's comments, rules and sources go; the mini apps' stay", async () => {
  const db = await migratedFrom(async (db) => {
    await sql`
      INSERT INTO comments (id, user_id, scope, anchor_json, body, status, created_at, updated_at)
      VALUES ('c1', 'u1', 'plan:p1', '{}', 'tighten it', 'open', 't', 't')
    `.execute(db)
    await sql`
      INSERT INTO capability_rule (user_id, position, action, resource, effect, message)
      VALUES
        ('u1', 0, '*', '*', 'allow', NULL),
        ('u1', 1, 'tool:Bash', 'rm *', 'deny', NULL),
        ('u1', 2, 'mini-app:kanban', '*', 'deny', 'off'),
        ('u1', 3, 'skill:deploy', '*', 'deny', NULL),
        ('u1', 4, 'agent:reviewer', '*', 'allow', NULL),
        ('u1', 5, 'mcp:github/*', '*', 'ask', NULL),
        ('u1', 6, 'plugin:office', '*', 'allow', NULL),
        ('u1', 7, 'mini-app:*', 'untrusted', 'ask', NULL)
    `.execute(db)
    await sql`
      INSERT INTO capability_source
        (id, user_id, kind, project_id, name, config, source, created_at, updated_at)
      VALUES
        ('s1', 'u1', 'mini-app', '', 'kanban', '{}', 'local', 't', 't'),
        ('s2', 'u1', 'mcp', '', 'github', '{"headers":{"Authorization":"x"}}', 'local', 't', 't'),
        ('s3', 'u1', 'plugin', '', 'office', '{}', 'local', 't', 't'),
        ('s4', 'u1', 'agent', '', 'reviewer', '{}', 'local', 't', 't'),
        ('s5', 'u1', 'provider', '', 'openai', '{}', 'local', 't', 't')
    `.execute(db)
  })
  try {
    const tables = await sql<{ name: string }>`
      SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'comments'
    `.execute(db)
    expect(tables.rows).toEqual([])
    const rules = await sql<{ position: number; action: string }>`
      SELECT position, action FROM capability_rule WHERE user_id = 'u1' ORDER BY position
    `.execute(db)
    expect(rules.rows).toEqual([
      { position: 0, action: '*' },
      { position: 2, action: 'mini-app:kanban' },
      { position: 7, action: 'mini-app:*' },
    ])
    const sources = await sql<{ id: string }>`SELECT id FROM capability_source ORDER BY id`.execute(
      db,
    )
    expect(sources.rows).toEqual([{ id: 's1' }])
  } finally {
    await destroyDatabase(db)
  }
})
