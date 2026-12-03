import { sql, type Kysely } from 'kysely'

/**
 * Studio no longer connects model providers or runs plugins itself, so nothing writes a vault item
 * from either. The keys they left are still the person's: they stay, as the person's own items.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`UPDATE vault_items SET source = 'user' WHERE source IN ('provider', 'plugin')`.execute(db)
}
