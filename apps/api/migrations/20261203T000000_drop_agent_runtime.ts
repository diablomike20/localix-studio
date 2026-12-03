import { sql, type Kysely } from 'kysely'

/**
 * Studio no longer runs an agent of its own: chats are localixd's, run by the person's harnesses
 * (Claude Code, Codex, any ACP agent), and their transcripts live where those harnesses keep them.
 * Every table of the agent runtime goes — sessions, messages and their search index, runs, queues,
 * tool outputs, plans, usage, triggers, wakes, work, model provider connections and the semantic
 * index, and the chat's own view state (its drafts and open chat, kept by the chat now). The
 * profile's settings column is named for what is left in it, the editor's; a project's settings
 * were all the agent's (its prompt, model, budget, exclusions) and go too.
 */
const TABLES = [
  'agent_messages_fts',
  'tool_output_chunks',
  'agent_delivery_receipts',
  'agent_message_model_context',
  'agent_message_usage',
  'agent_turn_starts',
  'agent_queue_items',
  'tool_output_artifacts',
  'tool_usage',
  'skill_usage',
  'usage_events',
  'session_prompt_snapshots',
  'session_plans',
  'wake_outbox',
  'work_records',
  'mcp_channel_bindings',
  'config_proposals',
  'agent_external_session_keys',
  'agent_runs',
  'agent_messages',
  'agent_sessions',
  'triggers',
  'provider_connection_keys',
  'provider_connections',
  'semantic_items',
  'semantic_outbox',
  'semantic_collections',
  'semantic_settings',
  'user_view_state',
]

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`PRAGMA defer_foreign_keys = ON`.execute(db)
  for (const table of TABLES) await sql`DROP TABLE IF EXISTS ${sql.ref(table)}`.execute(db)
  await sql`ALTER TABLE user_profiles RENAME COLUMN agent_settings TO editor_settings`.execute(db)
  await sql`ALTER TABLE projects DROP COLUMN settings`.execute(db)
}
