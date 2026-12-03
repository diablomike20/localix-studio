import { sql, type Kysely } from 'kysely'
import { Migrator, type MigrationProvider, type MigrationResult } from 'kysely/migration'

import type { AppDatabase } from './types'
import { DEFAULT_USER_ID } from '../lib/env'
import { validateSchema } from './schema-integrity'
import { shippedMigrationSources, shippedMigrations } from './migration-provider'
import {
  recordMigrationDigests,
  verifyMigrationLedger,
  type MigrationSources,
} from './migration-ledger'
import { backupDatabaseBeforeMigration } from './connection'
import { startupDiag } from '../lib/startup-diagnostics'

/**
 * Bring a database to the latest schema, or leave it exactly as it was.
 *
 * Pending migrations and the schema check run in ONE transaction, so a migration that fails, or
 * a result that does not match the schema the migrations define, rolls everything back. An
 * existing database is snapshotted first. Ordering, the ledger and a database that knows a
 * migration this build does not (a downgrade) are the Kysely Migrator's own checks.
 */
export async function migrateToLatest(
  db: Kysely<AppDatabase>,
  options: {
    defaultUserId?: string
    migrations?: MigrationProvider
    /** The files behind a custom `migrations` provider, for the digest check. */
    migrationFolder?: string
  } = {},
): Promise<MigrationResult[]> {
  const migrations = options.migrations ?? shippedMigrations()
  // Digests are read from files, so only the shipped folder has them; a test's in-memory
  // provider still gets the missing-file check.
  const folder: MigrationSources | undefined = options.migrations
    ? options.migrationFolder
    : await shippedMigrationSources()
  // Before anything touches the database: a migration it ran must still exist, unchanged.
  await verifyMigrationLedger(db, migrations, folder)
  const known = await new Migrator({ db, provider: migrations }).getMigrations()
  const hasHistory = known.some((migration) => migration.executedAt)
  const pending = known.filter((migration) => !migration.executedAt)
  // A start that applies migrations is the slow one after an update, and nothing said so: the log
  // read as silence until the runtime answered. The shell mirrors stderr into its own log.
  const startedAt = performance.now()
  if (pending.length > 0) {
    startupDiag(
      `applying ${pending.length} database migration(s): ${pending.map((m) => m.name).join(', ')}`,
    )
  }
  if (hasHistory && pending.length > 0) await backupDatabaseBeforeMigration(db)
  const defaultUserId = options.defaultUserId?.trim() || DEFAULT_USER_ID

  // Data migrations sometimes need the already-resolved single-user identity,
  // but shipped migration files must remain self-contained (the bundle compiles them
  // in on their own and they cannot import src/lib/env.ts). A TEMP table
  // keeps that runtime value on this SQLite connection without adding durable
  // schema or reading process.env from a migration.
  await sql`
    CREATE TEMP TABLE IF NOT EXISTS localix_migration_context (
      default_user_id TEXT NOT NULL
    )
  `.execute(db)
  await sql`DELETE FROM localix_migration_context`.execute(db)
  await sql`
    INSERT INTO localix_migration_context (default_user_id)
    VALUES (${defaultUserId})
  `.execute(db)

  const results = await db.transaction().execute(async (trx) => {
    const { error, results } = await new Migrator({
      db: trx,
      provider: migrations,
    }).migrateToLatest()
    if (error) throw error
    await validateSchema(trx, migrations)
    await recordMigrationDigests(trx, folder)
    return results ?? []
  })

  if (pending.length > 0) {
    startupDiag(`database migrated in ${Math.round(performance.now() - startedAt)} ms`)
  }

  return results
}
