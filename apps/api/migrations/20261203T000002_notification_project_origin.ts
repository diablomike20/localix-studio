import { sql, type Kysely } from 'kysely'

/**
 * Notifications belong to a project, not to one of Studio's own chats: those chats are gone,
 * and a chat now lives in localixd. Rows about a chat or something in one are deleted (their
 * chat no longer exists), and the denormalized `session_id` becomes `project_id`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    DELETE FROM notification_inbox
    WHERE json_extract(origin_json, '$.kind') IN ('session', 'resource')
  `.execute(db)
  await sql`DROP INDEX IF EXISTS notification_inbox_user_session`.execute(db)
  await sql`ALTER TABLE notification_inbox DROP COLUMN session_id`.execute(db)
  await sql`ALTER TABLE notification_inbox ADD COLUMN project_id TEXT`.execute(db)
  await sql`CREATE INDEX notification_inbox_user_project ON notification_inbox (user_id, project_id)`.execute(
    db,
  )
}
