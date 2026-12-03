import { sql, type Kysely } from 'kysely'

/**
 * What the removed agent runtime left behind. Comments were a plan's (`plan:<id>`), and plans went
 * with the runtime. A capability rule or source is now only ever about a mini app: a chat's tools,
 * skills, agents, MCP servers and plugins are its harness's, so their rules and sources go (an MCP
 * source's config could hold a header's secret). A rule whose action could still match a mini
 * app (`*`, `mini-app:*`) stays where it was.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE comments`.execute(db)
  await sql`
    DELETE FROM capability_rule
    WHERE substr(action, 1, instr(action, ':')) IN ('tool:', 'skill:', 'agent:', 'mcp:', 'plugin:')
  `.execute(db)
  await sql`DELETE FROM capability_source WHERE kind <> 'mini-app'`.execute(db)
}
