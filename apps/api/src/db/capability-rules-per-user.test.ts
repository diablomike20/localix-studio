import { expect, test } from 'bun:test'
import { sql } from 'kysely'
import { createDatabase, destroyDatabase } from './connection'
import { migrateToLatest } from './migrator'
import { shippedMigrations } from './migration-provider'

const MIGRATION = '20261203T000003_capability_rules_per_user'

async function migratedFrom(seed: (db: ReturnType<typeof createDatabase>) => Promise<void>) {
  const db = createDatabase()
  const all = await shippedMigrations().getMigrations()
  const previous = Object.fromEntries(Object.entries(all).filter(([name]) => name < MIGRATION))
  await migrateToLatest(db, { migrations: { getMigrations: async () => previous } })
  await seed(db)
  // Up to this migration only: a later one may change these rows again.
  const through = Object.fromEntries(Object.entries(all).filter(([name]) => name <= MIGRATION))
  await migrateToLatest(db, { migrations: { getMigrations: async () => through } })
  return db
}

test("a person's rules keep their order and drop the removed agents' rows and the agent key", async () => {
  const db = await migratedFrom(async (db) => {
    await sql`
      INSERT INTO capability_rule
        (user_id, agent_id, position, action, resource, effect, message, origin_json)
      VALUES
        ('u1', 'builtin:localix', 0, 'tool:*', '*', 'allow', NULL, NULL),
        ('u1', 'builtin:localix', 1, 'mini-app:kanban', '*', 'deny', 'off', NULL),
        ('u1', 'agent:reviewer', 0, 'tool:Bash', '*', 'deny', NULL,
          '{"kind":"agent-proposal","sessionId":"s","proposalId":"p","at":"t"}'),
        ('u2', 'builtin:localix', 0, 'mini-app:chess', '*', 'allow', NULL, NULL)
    `.execute(db)
    await sql`
      INSERT INTO capability_policy_revision (user_id, agent_id, revision)
      VALUES ('u1', 'builtin:localix', 7), ('u1', 'agent:reviewer', 3)
    `.execute(db)
  })
  try {
    const columns = await sql<{ name: string }>`PRAGMA table_info(capability_rule)`.execute(db)
    expect(columns.rows.map((c) => c.name).sort()).toEqual(
      ['user_id', 'position', 'action', 'resource', 'effect', 'message'].sort(),
    )
    const rules = await sql<{ user_id: string; position: number; action: string; effect: string }>`
      SELECT user_id, position, action, effect FROM capability_rule ORDER BY user_id, position
    `.execute(db)
    expect(rules.rows).toEqual([
      { user_id: 'u1', position: 0, action: 'tool:*', effect: 'allow' },
      { user_id: 'u1', position: 1, action: 'mini-app:kanban', effect: 'deny' },
      { user_id: 'u2', position: 0, action: 'mini-app:chess', effect: 'allow' },
    ])
    const revisions = await sql<{ user_id: string; revision: number }>`
      SELECT user_id, revision FROM capability_policy_revision ORDER BY user_id
    `.execute(db)
    expect(revisions.rows).toEqual([{ user_id: 'u1', revision: 7 }])
  } finally {
    await destroyDatabase(db)
  }
})
