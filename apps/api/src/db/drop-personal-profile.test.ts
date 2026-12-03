import { expect, test } from 'bun:test'
import { sql } from 'kysely'
import { createDatabase, destroyDatabase } from './connection'
import { migrateToLatest } from './migrator'
import { shippedMigrations } from './migration-provider'

test("removes personal fields while the settings survive to today's editor_settings column", async () => {
  const db = createDatabase()
  const migrationName = '20261012T000000_drop_personal_profile'
  const all = await shippedMigrations().getMigrations()
  const previous = Object.fromEntries(Object.entries(all).filter(([name]) => name < migrationName))
  try {
    await migrateToLatest(db, { migrations: { getMigrations: async () => previous } })
    await sql`
      INSERT INTO user_profiles (user_id, name, role, expertise, preferences, working_context,
        experience_level, main_use_case, response_defaults, ui_settings, agent_settings)
      VALUES ('profile-test', 'Name', 'Role', 'Expertise', 'Preferences', 'Context',
        'senior', 'write-code', 'Concise', '{"fontSize":"lg"}', '{"maxTurns":25}')
    `.execute(db)
    await migrateToLatest(db)
    const columns = await sql<{ name: string }>`PRAGMA table_info(user_profiles)`.execute(db)
    expect(columns.rows.map((column) => column.name).sort()).toEqual(
      ['user_id', 'ui_settings', 'editor_settings', 'updated_at'].sort(),
    )
    const row = await db
      .selectFrom('user_profiles')
      .selectAll()
      .where('user_id', '=', 'profile-test')
      .executeTakeFirstOrThrow()
    expect(row.ui_settings).toBe('{"fontSize":"lg"}')
    expect(row.editor_settings).toBe('{"maxTurns":25}')
  } finally {
    await destroyDatabase(db)
  }
})
