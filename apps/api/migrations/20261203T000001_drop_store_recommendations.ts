import { sql, type Kysely } from 'kysely'

/**
 * The Store no longer recommends: it lists, installs, updates and removes what its sources offer.
 * What the person turned down and what was shown, opened and installed for recommendations go.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS store_recommendation_dismissals`.execute(db)
  await sql`DROP TABLE IF EXISTS store_recommendation_events`.execute(db)
}
