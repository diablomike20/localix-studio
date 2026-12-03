import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { Database } from 'bun:sqlite'

import { describe, expect, test, beforeAll, afterAll } from 'bun:test'
import { sql } from 'kysely'

import { backupDatabaseBeforeMigration, createDatabase, destroyDatabase } from './connection'
import { migrateToLatest } from './migrator'

const tempDir = join(tmpdir(), `localix-db-tests-${process.pid}`)

describe('apps/api db layer', () => {
  beforeAll(async () => {
    await mkdir(tempDir, { recursive: true })
  })

  afterAll(async () => {
    await rm(tempDir, { recursive: true, force: true })
  })

  test('migrations create the complete schema with valid foreign keys', async () => {
    const db = createDatabase({ filename: join(tempDir, `${randomUUID()}.sqlite`) })

    await migrateToLatest(db)

    const sqliteTables = await db
      .selectFrom('sqlite_master')
      .select(['name', 'type'])
      .where('type', '=', 'table')
      .execute()

    const tables = sqliteTables.map((row) => row.name)
    expect(tables).toEqual(
      expect.arrayContaining([
        'projects',
        'ref_sequence_counters',
        'user_profiles',
        'vault_items',
        'vault_item_versions',
        'vault_aliases',
        'vault_folders',
        'vault_item_bindings',
        'vault_audit',
        'capability_source',
        'capability_rule',
        'notification_events',
        'notification_inbox',
        'change_events',
        'mini_app_marketplaces',
      ]),
    )
    // The task board is a plugin with its own store; a core table for it would be a second owner.
    expect(tables).not.toContain('kanban_tasks')
    expect(tables).not.toContain('kanban_comments')
    expect(tables).not.toContain('provider_usage_snapshot_cache')
    // Studio runs no agent of its own (chats are localixd's): the agent runtime's tables, and the
    // journals removed before them, must not return to the canonical schema.
    for (const dropped of [
      'agent_session_entries',
      'agent_run_events',
      'agent_run_checkpoints',
      'agent_compactions',
      'session_edits',
      'agent_sessions',
      'agent_messages',
      'agent_messages_fts',
      'agent_runs',
      'agent_queue_items',
      'agent_delivery_receipts',
      'provider_connections',
      'provider_connection_keys',
      'usage_events',
      'triggers',
      'work_records',
      'semantic_items',
      'user_view_state',
      'skill_usage',
      'comments',
    ]) {
      expect(tables).not.toContain(dropped)
    }
    // A project keeps its identity and folder; its settings were all the agent's.
    const projectColumns = await sql<{ name: string }>`PRAGMA table_xinfo(projects)`.execute(db)
    expect(projectColumns.rows.map((row) => row.name)).not.toContain('settings')

    // The frozen baseline runs first; every later schema change is its own ledger row after it.
    const migrations = await sql<{ name: string }>`
      SELECT name FROM kysely_migration ORDER BY name
    `.execute(db)
    expect(migrations.rows[0]?.name).toBe('20260601T000000_init_schema')

    // The baseline seeded an MCP server for the default user; Studio has no MCP client of its
    // own any more, so only mini apps are capability sources and the seed is gone.
    expect(
      await db
        .selectFrom('capability_source')
        .select('kind')
        .where('kind', '<>', 'mini-app')
        .execute(),
    ).toEqual([])

    const foreignKeyErrors = await sql<unknown>`PRAGMA foreign_key_check`.execute(db)
    expect(foreignKeyErrors.rows).toEqual([])

    await destroyDatabase(db)
  })

  test('pre-migration snapshots include committed WAL data', async () => {
    const filename = join(tempDir, `${randomUUID()}.sqlite`)
    const db = createDatabase({ filename })
    await migrateToLatest(db)
    await sql`INSERT INTO user_profiles (user_id, editor_settings) VALUES ('snapshot-user', 'Snapshot')`.execute(
      db,
    )

    const backup = await backupDatabaseBeforeMigration(db)
    expect(backup).toBeString()
    const snapshot = new Database(backup!, { strict: true })
    try {
      expect(
        snapshot
          .query<{ editor_settings: string }, []>(
            "SELECT editor_settings FROM user_profiles WHERE user_id = 'snapshot-user'",
          )
          .get()?.editor_settings,
      ).toBe('Snapshot')
    } finally {
      snapshot.close()
      await destroyDatabase(db)
    }
  })
})
