import { expect, test } from 'bun:test'
import { sql } from 'kysely'
import { createDatabase, destroyDatabase } from './connection'
import { migrateToLatest } from './migrator'
import { shippedMigrations } from './migration-provider'

const MIGRATION = '20261203T000004_vault_sources_without_runtime'

test('keys a model provider or a plugin left in the vault stay, as the person’s own items', async () => {
  const db = createDatabase()
  try {
    const all = await shippedMigrations().getMigrations()
    const previous = Object.fromEntries(Object.entries(all).filter(([name]) => name < MIGRATION))
    await migrateToLatest(db, { migrations: { getMigrations: async () => previous } })
    await sql`
      INSERT INTO vault_items (id, user_id, kind, name, source, created_at, updated_at)
      VALUES
        ('a', 'u1', 'api-key', 'OpenRouter', 'provider', 't', 't'),
        ('b', 'u1', 'api-key', 'Linear token', 'plugin', 't', 't'),
        ('c', 'u1', 'api-key', 'Database password', 'mini-app', 't', 't'),
        ('d', 'u1', 'password', 'Mine', 'user', 't', 't')
    `.execute(db)
    await migrateToLatest(db)
    const rows = await sql<{ id: string; source: string }>`
      SELECT id, source FROM vault_items ORDER BY id
    `.execute(db)
    expect(rows.rows).toEqual([
      { id: 'a', source: 'user' },
      { id: 'b', source: 'user' },
      { id: 'c', source: 'mini-app' },
      { id: 'd', source: 'user' },
    ])
  } finally {
    await destroyDatabase(db)
  }
})
