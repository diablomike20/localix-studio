import { sql, type Kysely } from 'kysely'

/**
 * Capability rules belong to the person now, not to an agent. Studio had agents of its own and
 * kept one rule list per agent; with the runtime gone the only list left is the one the mini apps
 * and the Store read, stored under `builtin:localix`. That list becomes the person's, every other
 * agent's list goes, and so does `origin_json`, whose one kind was an agent's proposal.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE "capability_rule_next" (
      "user_id" text not null,
      "position" integer not null,
      "action" text not null,
      "resource" text default '*' not null,
      "effect" text not null,
      "message" text,
      primary key ("user_id", "position")
    )
  `.execute(db)
  await sql`
    INSERT INTO "capability_rule_next" (user_id, position, action, resource, effect, message)
    SELECT user_id, position, action, resource, effect, message
    FROM "capability_rule" WHERE agent_id = 'builtin:localix'
  `.execute(db)
  await sql`DROP TABLE "capability_rule"`.execute(db)
  await sql`ALTER TABLE "capability_rule_next" RENAME TO "capability_rule"`.execute(db)

  await sql`
    CREATE TABLE "capability_policy_revision_next" (
      "user_id" text primary key not null,
      "revision" integer not null default 0
    )
  `.execute(db)
  await sql`
    INSERT INTO "capability_policy_revision_next" (user_id, revision)
    SELECT user_id, revision FROM "capability_policy_revision" WHERE agent_id = 'builtin:localix'
  `.execute(db)
  await sql`DROP TABLE "capability_policy_revision"`.execute(db)
  await sql`ALTER TABLE "capability_policy_revision_next" RENAME TO "capability_policy_revision"`.execute(db)
}
